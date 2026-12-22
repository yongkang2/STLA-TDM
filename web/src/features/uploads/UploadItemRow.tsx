import { Action } from '../../app/Action.tsx'
import { useState, type ReactNode } from 'react'
import { Highlight } from '../../app/Highlight.tsx'
import { errorMessageKey } from '../../api/errorMessages.ts'
import { MiddleName } from '../../app/TableColumns.tsx'
import { downloadItems } from './download.ts'
import { listUploadEntries, type UploadEntry, type UploadItem } from '../../api/uploads.ts'
import type { MessageKey } from '../../i18n/messages.ts'
import { useI18n } from '../../i18n/useI18n.ts'
import { formatBytes } from './collect.ts'
import { PreviewFileName } from './PreviewFileName.tsx'

const shownEntries = 200

interface Props {
  projectId: string
  item: UploadItem
  canWithdraw: boolean
  selection?: ReactNode
  // Set when the item is shown outside its own folder, as in search results.
  location?: string
  matches?: string[]
  /** The search that found this item; its matched terms are marked in the name. */
  query?: string
  // Extra details or actions that belong to where the item is shown.
  extra?: ReactNode
  // Offered on live items that may be filed under another folder.
  onMove?: (item: UploadItem) => void
  onChanged: () => void
  onFailure: (message: string | undefined) => void
}

// One published or unfinished item: its details, the download of the original, and the withdrawal.
export function UploadItemRow({ projectId, item, selection, location, matches, query, extra, onMove, onChanged, onFailure }: Props) {
  const { t, locale } = useI18n()
  const [entries, setEntries] = useState<UploadEntry[]>()

  const format = (value: string) => new Intl.DateTimeFormat(locale, { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(value))
  const live = item.state === 'published' && !item.withdrawn

  // The server rechecks the latest published state on the entries request, so a withdrawn item is refused before the browser starts.
  const download = async (path?: string) => {
    onFailure(undefined)
    try {
      await downloadItems(projectId, [item], path)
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

  const summary = [
    formatBytes(item.byteSize),
    item.kind === 'directory' && t('uploads.entries', { count: item.entryCount }),
    item.state === 'published' && item.uploadedByName,
    item.state === 'published' && format(item.uploadedAt),
  ].filter(Boolean).join(' · ')

  return (
    <li className="upload-item" data-withdrawn={item.withdrawn || undefined}>
      {selection}
      <svg className="upload-icon" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.65" strokeLinejoin="round">
        <path d={item.kind === 'directory' ? 'M3 7h6l2 2h10v11H3z' : 'M6 3h8l5 5v13H6z M14 3v6h5'} />
      </svg>
      <div className="upload-info">
        <div className="upload-name">
          <PreviewFileName item={item} projectId={projectId}>
            {query ? <Highlight text={item.rootName} query={query} /> : <MiddleName name={item.rootName} />}
          </PreviewFileName>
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
        {extra}
      </div>

      {live && (
        <div className="upload-actions">
          <Action intent="utility" size="small" onClick={() => void download()}>
            {item.kind === 'directory' ? t('uploads.downloadZip') : t('uploads.download')}
          </Action>
          {item.kind === 'directory' && (
            <Action intent="utility" size="small" aria-expanded={entries !== undefined} onClick={() => void toggleFiles()}>
              {entries ? t('uploads.hideFiles') : t('uploads.showFiles')}
            </Action>
          )}
          {onMove && (
            <Action intent="utility" size="small" aria-label={t('resources.moveItem', { name: item.rootName })} onClick={() => onMove(item)}>
              {t('resources.move')}
            </Action>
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
                  <Action intent="inline" className="link-button" onClick={() => void download(entry.path)}>
                    {t('uploads.download')}
                    <span className="sr-only"> {entry.path}</span>
                  </Action>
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
