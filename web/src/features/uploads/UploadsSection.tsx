import { Alert, Button, Input, Progress } from 'antd'
import { useCallback, useEffect, useRef, useState, type ChangeEvent, type DragEvent } from 'react'
import { errorMessageKey } from '../../api/errorMessages.ts'
import { newOperationId } from '../../api/client.ts'
import {
  beginUpload,
  completeUpload,
  listUploads,
  putUploadDirectory,
  putUploadFile,
  type UploadItem,
} from '../../api/uploads.ts'
import type { MessageKey } from '../../i18n/messages.ts'
import { useI18n } from '../../i18n/useI18n.ts'
import { formatBytes, jobsFromDrop, jobsFromFiles, jobsFromFolderPicker, type PendingJob } from './collect.ts'

interface Row {
  job: PendingJob
  itemId: string
  sent: Set<string>
  sentBytes: number
  status: 'queued' | 'uploading' | 'verifying' | 'failed'
  error?: string
}

interface Props {
  projectId: string
  experimentId: string
  canUpload: boolean
  onChanged: () => void
}

const folderPickerAttributes = { webkitdirectory: '', directory: '' } as Record<string, string>

// Files and folders of one test: pick or drop them, watch each item upload, retry the ones that failed.
export function UploadsSection({ projectId, experimentId, canUpload, onChanged }: Props) {
  const { t, locale } = useI18n()
  const [items, setItems] = useState<UploadItem[]>([])
  const [rows, setRows] = useState<Row[]>([])
  const [comment, setComment] = useState('')
  const [failure, setFailure] = useState<string>()
  const filePicker = useRef<HTMLInputElement>(null)
  const folderPicker = useRef<HTMLInputElement>(null)
  // Items go up one after another so a large folder does not starve the others or the shared drive.
  const chain = useRef<Promise<void>>(Promise.resolve())

  const refresh = useCallback(() => {
    listUploads(projectId, experimentId)
      .then((list) => {
        setItems(list)
        setFailure(undefined)
      })
      .catch((error: unknown) => setFailure(t(errorMessageKey(error))))
  }, [projectId, experimentId, t])

  useEffect(refresh, [refresh])

  const patch = (key: string, change: Partial<Row>) => setRows((current) => current.map((r) => (r.job.key === key ? { ...r, ...change } : r)))

  const run = async (row: Row) => {
    const key = row.job.key
    try {
      patch(key, { status: 'uploading', error: undefined })
      await beginUpload(projectId, experimentId, row.itemId, row.job.name, row.job.kind, row.job.comment)
      for (const entry of row.job.entries) {
        if (row.sent.has(entry.path)) continue
        if (entry.kind === 'directory') await putUploadDirectory(row.itemId, entry.path)
        else await putUploadFile(row.itemId, entry.path, entry.file!)
        row.sent.add(entry.path)
        row.sentBytes += entry.size
        patch(key, { sentBytes: row.sentBytes })
      }
      patch(key, { status: 'verifying' })
      await completeUpload(row.itemId, row.job.entries.map((e) => ({ path: e.path, kind: e.kind, size: e.size })))
      setRows((current) => current.filter((r) => r.job.key !== key))
      refresh()
      onChanged()
    } catch (error) {
      patch(key, { status: 'failed', error: t(errorMessageKey(error)) })
    }
  }

  const enqueue = (row: Row) => {
    chain.current = chain.current.then(() => run(row))
  }

  const start = (jobs: PendingJob[]) => {
    if (jobs.length === 0) return
    const added = jobs.map<Row>((job) => ({ job, itemId: newOperationId(), sent: new Set(), sentBytes: 0, status: 'queued' }))
    setRows((current) => [...current, ...added])
    setComment('')
    added.forEach(enqueue)
  }

  const note = comment.trim() === '' ? null : comment.trim()
  const picked = (build: (files: File[], comment: string | null) => PendingJob[]) => (event: ChangeEvent<HTMLInputElement>) => {
    start(build(Array.from(event.target.files ?? []), note))
    event.target.value = ''
  }
  const dropped = (event: DragEvent<HTMLDivElement>) => {
    event.preventDefault()
    void jobsFromDrop(event.dataTransfer, note).then(start)
  }

  const format = (value: string) => new Intl.DateTimeFormat(locale, { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(value))
  const describe = (item: UploadItem) => {
    if (item.state === 'published') {
      return `${formatBytes(item.byteSize)} · ${t('uploads.entries', { count: item.entryCount })} · ${item.uploadedByName} · ${format(item.uploadedAt)}`
    }
    return `${formatBytes(item.byteSize)} · ${t('uploads.entries', { count: item.entryCount })}`
  }

  return (
    <section className="uploads" aria-label={t('uploads.title')}>
      <h2>{t('uploads.title')}</h2>
      {failure && <Alert type="error" showIcon title={failure} role="alert" style={{ marginBottom: 12 }} />}

      {canUpload && (
        <div className="upload-drop" onDragOver={(event) => event.preventDefault()} onDrop={dropped}>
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
                <div className="upload-meta">
                  {formatBytes(total)} · {t(`uploads.status.${row.status}` as MessageKey)}
                </div>
                {row.status !== 'failed' && (
                  <Progress percent={total === 0 ? (row.status === 'verifying' ? 100 : 0) : Math.floor((row.sentBytes / total) * 100)} size="small" showInfo={false} />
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

      {items.length === 0 && rows.length === 0 ? (
        <p className="setup-intro">{t('uploads.none')}</p>
      ) : (
        <ul className="upload-list">
          {items.map((item) => (
            <li key={item.itemId} className={item.withdrawn ? 'upload-withdrawn' : undefined}>
              <div className="upload-name">
                {item.rootName}
                {item.kind === 'directory' && <span className="upload-tag">{t('uploads.folder')}</span>}
              </div>
              <div className="upload-meta">{describe(item)}</div>
              {item.state !== 'published' && <div className="upload-meta">{t(`uploads.state.${item.state}` as MessageKey)}</div>}
              {item.withdrawn && (
                <div className="upload-meta">
                  {t('uploads.withdrawnBy', { name: item.withdrawnByName ?? '', time: item.withdrawnAt ? format(item.withdrawnAt) : '' })}
                </div>
              )}
              {item.comment && <div className="upload-comment">{item.comment}</div>}
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}
