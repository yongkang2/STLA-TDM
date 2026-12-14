import { Button, Checkbox, Input, Progress } from 'antd'
import { StatusAlert as Alert } from '../../app/StatusAlert.tsx'
import { notifyInBackground, useLeaveGuard } from '../../app/notify.ts'
import { useCallback, useEffect, useImperativeHandle, useMemo, useRef, useState, type ChangeEvent, type DragEvent, type Ref } from 'react'
import { errorMessageKey } from '../../api/errorMessages.ts'
import { apiFetch, newOperationId } from '../../api/client.ts'
import {
  beginUpload,
  completeUpload,
  listUploads,
  putUploadDirectory,
  putUploadFile,
  type UploadItem,
  type UploadScope,
} from '../../api/uploads.ts'
import type { MessageKey } from '../../i18n/messages.ts'
import { useI18n } from '../../i18n/useI18n.ts'
import { UploadItemRow } from './UploadItemRow.tsx'
import { formatBytes, jobsFromDrop, jobsFromFiles, jobsFromFolderPicker, type PendingJob } from './collect.ts'

interface Row {
  job: PendingJob
  itemId: string
  sent: Set<string>
  sentBytes: number
  startedAt?: number
  status: 'queued' | 'uploading' | 'verifying' | 'failed'
  error?: string
}

// Shows bytes sent and the time left, refreshed at most once a second so the numbers stay readable.
export function UploadProgressText({ sent, total, startedAt }: { sent: number; total: number; startedAt: number }) {
  const { t } = useI18n()
  const latest = useRef(sent)
  latest.current = sent
  const [shown, setShown] = useState({ sent, at: Date.now() })
  useEffect(() => {
    const timer = window.setInterval(() => setShown({ sent: latest.current, at: Date.now() }), 1000)
    return () => window.clearInterval(timer)
  }, [])
  const elapsed = (shown.at - startedAt) / 1000
  const values = { sent: formatBytes(shown.sent), total: formatBytes(total) }
  if (shown.sent <= 0 || elapsed < 1) return <div className="upload-meta upload-detail">{t('uploads.progressNoEta', values)}</div>
  const seconds = Math.max(1, Math.ceil((total - shown.sent) / (shown.sent / elapsed)))
  return (
    <div className="upload-meta upload-detail">
      {seconds >= 90
        ? t('uploads.progressDetailMinutes', { ...values, minutes: Math.ceil(seconds / 60) })
        : t('uploads.progressDetail', { ...values, seconds })}
    </div>
  )
}

interface Props {
  projectId: string
  scope: UploadScope
  showPicker?: boolean
  hideItems?: boolean
  title?: string
  canUpload: boolean
  memberId: string | undefined
  isAdmin: boolean
  onMove?: (item: UploadItem) => void
  onChanged: () => void
  dropRef?: Ref<UploadDropTarget>
  onQueued?: () => void
  listedItems?: UploadItem[]
}

export interface UploadDropTarget {
  drop: (transfer: DataTransfer) => void
}

const folderPickerAttributes = { webkitdirectory: '', directory: '' } as Record<string, string>

// Files and folders of one test or resource folder: pick or drop them, watch each item upload, retry the ones that failed.
export function UploadsSection({ projectId, scope, title, canUpload, memberId, hideItems = false, showPicker = true,
  onMove, onChanged, dropRef, onQueued, listedItems }: Props) {
  const { t } = useI18n()
  const target = useMemo<UploadScope>(() => ({ kind: scope.kind, id: scope.id }), [scope.kind, scope.id])
  const [loadedItems, setLoadedItems] = useState<UploadItem[]>([])
  const items = listedItems ?? loadedItems
  const loadsItems = listedItems === undefined
  const [rows, setRows] = useState<Row[]>([])
  const [comment, setComment] = useState('')
  const [failure, setFailure] = useState<string>()
  const [notice, setNotice] = useState<string>()
  const [selected, setSelected] = useState<string[]>([])
  const [downloading, setDownloading] = useState(false)
  const shownItems = items.filter(item => !item.withdrawn && (!hideItems || item.state === 'staging' || item.state === 'failed'))
  const live = items.filter((item) => item.state === 'published' && !item.withdrawn)
  const selectedItems = live.filter((item) => selected.includes(item.itemId))
  const batchDownload = async () => {
    const query = new URLSearchParams(selectedItems.map((item) => ['item', item.itemId]))
    const url = `/api/projects/${projectId}/uploads/batch-download?${query}`
    setDownloading(true)
    setNotice(undefined)
    try {
      const { unavailable } = await apiFetch<{ unavailable: string[] }>(url + '&check=true')
      if (unavailable.length > 0) {
        setNotice(t('uploads.batchUnavailable', {
          names: selectedItems.filter((item) => unavailable.includes(item.itemId)).map((item) => item.rootName).join(', '),
        }))
        return
      }
      const link = document.createElement('a')
      link.href = url
      link.download = ''
      document.body.append(link)
      link.click()
      link.remove()
    } catch (error) {
      setNotice(t(errorMessageKey(error)))
    } finally {
      setDownloading(false)
    }
  }
  const filePicker = useRef<HTMLInputElement>(null)
  const folderPicker = useRef<HTMLInputElement>(null)
  // Items go up one after another so a large folder does not starve the others or the shared drive.
  const chain = useRef<Promise<void>>(Promise.resolve())

  const refresh = useCallback(() => {
    if (!loadsItems) return
    listUploads(projectId, target)
      .then((list) => {
        setLoadedItems(list)
        setFailure(undefined)
      })
      .catch((error: unknown) => setFailure(t(errorMessageKey(error))))
  }, [loadsItems, projectId, target, t])

  useLeaveGuard(rows.some((row) => row.status !== 'failed'))
  useEffect(refresh, [refresh])

  const patch = (key: string, change: Partial<Row>) => setRows((current) => current.map((r) => (r.job.key === key ? { ...r, ...change } : r)))

  const run = async (row: Row) => {
    const key = row.job.key
    try {
      patch(key, { status: 'uploading', error: undefined, startedAt: row.startedAt ?? Date.now() })
      row.startedAt ??= Date.now()
      const source = row.job.entries.map(({ path, kind, size, file }) => ({ path, kind, size, lastModified: file?.lastModified }))
      const { missingDirectories } = await beginUpload(projectId, target, row.itemId, row.job.name, row.job.kind, row.job.comment, source)
      const entries = row.job.entries.concat(missingDirectories.map(path => ({ path, kind: 'directory' as const, size: 0 })))
      for (const entry of entries) {
        if (row.sent.has(entry.path)) continue
        if (entry.kind === 'directory') await putUploadDirectory(row.itemId, entry.path)
        else await putUploadFile(row.itemId, entry.path, entry.file!)
        row.sent.add(entry.path)
        row.sentBytes += entry.size
        patch(key, { sentBytes: row.sentBytes })
      }
      patch(key, { status: 'verifying' })
      await completeUpload(row.itemId, entries.map((e) => ({ path: e.path, kind: e.kind, size: e.size })))
      setRows((current) => current.filter((r) => r.job.key !== key))
      refresh()
      onChanged()
      notifyInBackground(row.job.name, t('notify.uploadDone'))
    } catch (error) {
      patch(key, { status: 'failed', error: t(errorMessageKey(error)) })
      notifyInBackground(row.job.name, t('notify.uploadFailed'))
    }
  }

  const enqueue = (row: Row) => {
    chain.current = chain.current.then(() => run(row))
  }

  const start = (jobs: PendingJob[], itemId?: string) => {
    if (jobs.length === 0) return
    onQueued?.()
    setNotice(undefined)
    const added = jobs.map<Row>((job) => ({ job, itemId: itemId ?? newOperationId(), sent: new Set(), sentBytes: 0, status: 'queued' }))
    setRows((current) => [...current.filter((r) => itemId === undefined || r.itemId !== itemId), ...added])
    setComment('')
    added.forEach(enqueue)
  }

  const note = comment.trim() === '' ? null : comment.trim()
  const picked = (build: (files: File[], comment: string | null) => PendingJob[]) => (event: ChangeEvent<HTMLInputElement>) => {
    start(build(Array.from(event.target.files ?? []), note))
    event.target.value = ''
  }
  // Picking the sources of an unfinished item again continues the same upload identity, so published items and the uploader stay untouched.
  const reselected = (item: UploadItem) => (event: ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(event.target.files ?? [])
    const jobs = (item.kind === 'directory' ? jobsFromFolderPicker(files, item.comment) : jobsFromFiles(files, item.comment)).filter((job) => job.name === item.rootName)
    if (jobs.length === 1) start(jobs, item.itemId)
    else setNotice(t('uploads.reselectMismatch', { name: item.rootName }))
    event.target.value = ''
  }
  const drop = (transfer: DataTransfer) => {
    if (!canUpload) return
    onQueued?.()
    void jobsFromDrop(transfer, showPicker ? note : null).then(start).catch((error: unknown) => setNotice(t(errorMessageKey(error))))
  }
  useImperativeHandle(dropRef, () => ({ drop }))

  const dropped = (event: DragEvent<HTMLDivElement>) => {
    event.preventDefault()
    event.stopPropagation()
    drop(event.dataTransfer)
  }

  if (hideItems && (!canUpload || !showPicker) && rows.length === 0 && shownItems.length === 0 && !failure && !notice)
    return null

  return (
    <section className="uploads" aria-label={title ?? t('uploads.title')}>
      <h2>{title ?? t('uploads.title')}</h2>
      {(failure ?? notice) && <Alert type="error" showIcon title={failure ?? notice} role="alert" style={{ marginBottom: 12 }} />}

      {canUpload && showPicker && (
        <div className="upload-drop" onDragOver={dropRef ? undefined : (event) => event.preventDefault()}
          onDrop={dropRef ? undefined : dropped}>
          <div className="setup-actions">
            <Button onClick={() => filePicker.current?.click()}>{t('uploads.addFiles')}</Button>
            <Button onClick={() => folderPicker.current?.click()}>{t('uploads.addFolder')}</Button>
          </div>
          <input ref={filePicker} type="file" multiple hidden aria-label={t('uploads.addFiles')} onChange={picked(jobsFromFiles)} />
          <input ref={folderPicker} type="file" multiple hidden aria-label={t('uploads.addFolder')} {...folderPickerAttributes} onChange={picked(jobsFromFolderPicker)} />
          <p className="upload-hint">{t('uploads.dropHint')}</p>
          <Input
            aria-label={t('uploads.comment')}
            placeholder={t('uploads.comment')}
            maxLength={2000}
            value={comment}
            onChange={(event) => setComment(event.target.value)}
          />
        </div>
      )}

      {rows.length > 0 && (
        <ul className="upload-list" aria-label={t('uploads.inProgress')}>
          {rows.map((row) => {
            const total = row.job.entries.reduce((sum, e) => sum + e.size, 0)
            return (
              <li key={row.job.key}>
                <div className="upload-name">{row.job.name}</div>
                <div className="upload-meta" role="status">
                  {formatBytes(total)} · {t(`uploads.status.${row.status}` as MessageKey)}
                </div>
                {row.status === 'uploading' && row.startedAt !== undefined && total > 0 && <UploadProgressText sent={row.sentBytes} total={total} startedAt={row.startedAt} />}
                {row.status !== 'failed' && (
                  <Progress aria-label={t('uploads.progress', { name: row.job.name })} percent={total === 0 ? (row.status === 'verifying' ? 100 : 0) : Math.floor((row.sentBytes / total) * 100)} size="small" status="normal" showInfo={false} />
                )}
                {row.status === 'failed' && (
                  <>
                    <Alert type="error" showIcon title={row.error} role="alert" />
                    <div className="setup-actions">
                      <Button onClick={() => enqueue(row)}>{t('uploads.retry')}</Button>
                      <Button onClick={() => setRows((current) => current.filter((r) => r.job.key !== row.job.key))}>{t('uploads.dismiss')}</Button>
                    </div>
                  </>
                )}
              </li>
            )
          })}
        </ul>
      )}

      {!hideItems && live.length > 1 && (
        <div className="setup-actions">
          <Button loading={downloading} disabled={selectedItems.length < 2} onClick={() => void batchDownload()}>
            {t('uploads.batchDownload', { count: selectedItems.length })}
          </Button>
        </div>
      )}
      {!hideItems && items.length === 0 && rows.length === 0 && <p className="setup-intro">{t('uploads.none')}</p>}
      {shownItems.length > 0 && (
        <ul className="upload-list">
          {shownItems.map((item) => (
            <UploadItemRow
              key={item.itemId}
              projectId={projectId}
              item={item}
              selection={live.length > 1 && live.includes(item) && (
                <Checkbox
                  aria-label={t('uploads.select', { name: item.rootName })}
                  checked={selected.includes(item.itemId)}
                  disabled={!selected.includes(item.itemId) && selectedItems.length >= 50}
                  onChange={(event) => setSelected((current) => event.target.checked
                    ? [...current, item.itemId]
                    : current.filter((id) => id !== item.itemId))}
                  style={{ marginInlineEnd: 8 }}
                />
              )}
              canWithdraw={false}
              onMove={onMove}
              extra={(item.uploadedBy === '' || item.uploadedBy === memberId) && canUpload && (item.state === 'failed' || item.state === 'staging') && !rows.some((r) => r.itemId === item.itemId) && (
                <div className="setup-actions">
                  <Button size="small" onClick={(event) => event.currentTarget.nextElementSibling instanceof HTMLInputElement && event.currentTarget.nextElementSibling.click()}>
                    {t(item.kind === 'directory' ? 'uploads.reselectFolder' : 'uploads.reselectFile')}
                  </Button>
                  <input
                    type="file"
                    multiple={item.kind === 'directory'}
                    hidden
                    aria-label={t('uploads.reselect', { name: item.rootName })}
                    {...(item.kind === 'directory' ? folderPickerAttributes : {})}
                    onChange={reselected(item)}
                  />
                </div>
              )}
              onChanged={() => {
                refresh()
                onChanged()
              }}
              onFailure={setNotice}
            />
          ))}
        </ul>
      )}
    </section>
  )
}
