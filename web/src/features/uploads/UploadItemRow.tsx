import { Link } from 'react-router'
import { Button, Popconfirm } from 'antd'
import { useState, type ReactNode } from 'react'
import { errorMessageKey } from '../../api/errorMessages.ts'
import { downloadUrl, listUploadEntries, withdrawUpload, type UploadEntry, type UploadItem } from '../../api/uploads.ts'
import type { MessageKey } from '../../i18n/messages.ts'
import { useI18n } from '../../i18n/useI18n.ts'
import { formatBytes } from './collect.ts'

const shownEntries = 200

interface Props {
  projectId: string
  item: UploadItem
  canWithdraw: boolean
  selection?: ReactNode
  // Set when the item is shown outside its own folder, as in search results.
  location?: string
  matches?: string[]
  // Extra details or actions that belong to where the item is shown.
  extra?: ReactNode
  // Offered on live items that may be filed under another folder.
  onMove?: (item: UploadItem) => void
  onChanged: () => void
  onFailure: (message: string | undefined) => void
}

// One published or unfinished item: its details, the download of the original, and the withdrawal.
export function UploadItemRow({ projectId, item, canWithdraw, selection, location, matches, extra, onMove, onChanged, onFailure }: Props) {
  const { t, locale } = useI18n()
  const [entries, setEntries] = useState<UploadEntry[]>()
  const [busy, setBusy] = useState(false)

  const format = (value: string) => new Intl.DateTimeFormat(locale, { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(value))
  const live = item.state === 'published' && !item.withdrawn

  // The server rechecks the latest published state on the entries request, so a withdrawn item is refused before the browser starts.
  const download = async (path?: string) => {
    onFailure(undefined)
    try {
      await listUploadEntries(projectId, item.itemId)
      const link = document.createElement('a')
      link.href = downloadUrl(projectId, item.itemId, path)
      link.download = ''
      document.body.append(link)
      link.click()
      link.remove()
    } catch (error) {
      onFailure(t(errorMessageKey(error)))
      onChanged()
    }
  }

  const toggleFiles = async () => {
    if (entries) {
      setEntries(undefined)
      return
    }
    try {
      setEntries(await listUploadEntries(projectId, item.itemId))
    } catch (error) {
      onFailure(t(errorMessageKey(error)))
      onChanged()
    }
  }

  const withdraw = async () => {
    onFailure(undefined)
    setBusy(true)
    try {
      await withdrawUpload(projectId, item.itemId)
      onChanged()
    } catch (error) {
      onFailure(t(errorMessageKey(error)))
    } finally {
      setBusy(false)
    }
  }

  const summary =
    item.state === 'published'
      ? `${formatBytes(item.byteSize)} · ${t('uploads.entries', { count: item.entryCount })} · ${item.uploadedByName} · ${format(item.uploadedAt)}`
      : `${formatBytes(item.byteSize)} · ${t('uploads.entries', { count: item.entryCount })}`

  return (
    <li className={item.withdrawn ? 'upload-withdrawn' : undefined}>
      <div className="upload-name">
        {selection}
        {item.rootName}
        {item.kind === 'directory' && <span className="upload-tag">{t('uploads.folder')}</span>}
      </div>
      {location && <div className="upload-meta">{t('resources.inFolder', { name: location })}</div>}
      <div className="upload-meta">{summary}</div>
      {matches?.map((path) => (
        <div className="upload-meta" key={path}>
          {t('resources.matchedFile', { path })}
        </div>
      ))}
      {item.state !== 'published' && <div className="upload-meta">{t(`uploads.state.${item.state}` as MessageKey)}</div>}
      {item.withdrawn && (
        <div className="upload-meta">{t('uploads.withdrawnBy', { name: item.withdrawnByName ?? '', time: item.withdrawnAt ? format(item.withdrawnAt) : '' })}</div>
      )}
      {item.withdrawalPending && <div className="upload-meta">{t('uploads.withdrawalPending')}</div>}
      {item.comment && <div className="upload-comment">{item.comment}</div>}
      {item.recordId && <Link to={`/experiments/${projectId}?test=${item.recordId}`}>{t('resources.openRecord')}</Link>}
      {extra}

      {live && (
        <div className="setup-actions">
          <Button size="small" onClick={() => void download()}>
            {item.kind === 'directory' ? t('uploads.downloadZip') : t('uploads.download')}
          </Button>
          {item.kind === 'directory' && (
            <Button size="small" aria-expanded={entries !== undefined} onClick={() => void toggleFiles()}>
              {entries ? t('uploads.hideFiles') : t('uploads.showFiles')}
            </Button>
          )}
          {onMove && (
            <Button size="small" aria-label={t('resources.moveItem', { name: item.rootName })} onClick={() => onMove(item)}>
              {t('resources.move')}
            </Button>
          )}
          {canWithdraw && !item.withdrawalPending && (
            <Popconfirm
              title={t('uploads.withdrawConfirm', { name: item.rootName })}
              okText={t('uploads.withdraw')}
              cancelText={t('uploads.cancel')}
              onConfirm={() => withdraw()}
            >
              <Button size="small" danger loading={busy}>
                {t('uploads.withdraw')}
              </Button>
            </Popconfirm>
          )}
        </div>
      )}

      {entries && (
        <ul className="upload-entries" aria-label={t('uploads.files', { name: item.rootName })}>
          {entries.slice(0, shownEntries).map((entry) => (
            <li key={`${entry.entryKind}:${entry.path}`}>
              <span className="upload-entry-path">{entry.entryKind === 'directory' ? `${entry.path}/` : entry.path}</span>
              {entry.entryKind === 'directory' ? (
                <span className="upload-meta">{t('uploads.emptyFolder')}</span>
              ) : (
                <>
                  <span className="upload-meta">{formatBytes(entry.size)}</span>
                  <button type="button" className="link-button" onClick={() => void download(entry.path)}>
                    {t('uploads.download')}
                    <span className="sr-only"> {entry.path}</span>
                  </button>
                </>
              )}
            </li>
          ))}
          {entries.length > shownEntries && <li className="upload-meta">{t('uploads.moreEntries', { count: entries.length - shownEntries })}</li>}
        </ul>
      )}
    </li>
  )
}
