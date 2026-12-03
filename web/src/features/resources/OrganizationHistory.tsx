import { useEffect, useState } from 'react'
import { getOrganizationHistory, type Catalog, type OrganizationEntry } from '../../api/catalog.ts'
import { errorMessageKey } from '../../api/errorMessages.ts'
import type { MessageKey } from '../../i18n/messages.ts'
import { useI18n } from '../../i18n/useI18n.ts'

// Who created, renamed, moved, added, or withdrew project folders and materials, newest first.
// `catalog` and `reload` only trigger a fresh read: folder changes arrive through the catalog, material changes through `reload`.
export function OrganizationHistory({ projectId, reload, catalog }: { projectId: string; reload: number; catalog: Catalog | undefined }) {
  const { t, locale } = useI18n()
  const [loaded, setLoaded] = useState<{ projectId: string; entries: OrganizationEntry[]; failure?: string }>()

  useEffect(() => {
    const controller = new AbortController()
    getOrganizationHistory(projectId, controller.signal)
      .then((entries) => setLoaded({ projectId, entries }))
      .catch((error: unknown) => {
        if (!controller.signal.aborted) setLoaded({ projectId, entries: [], failure: t(errorMessageKey(error)) })
      })
    return () => controller.abort()
  }, [projectId, reload, catalog, t])

  const entries = loaded?.projectId === projectId ? loaded.entries : []
  const place = (entry: OrganizationEntry, path: string[]) =>
    entry.recordId ? t('resources.recordOriginals') : path.length > 0 ? path.join(' / ') : t('resources.root')
  const describe = (entry: OrganizationEntry) => {
    const parent = (path: string[]) => place(entry, path.slice(0, -1))
    switch (entry.kind) {
      case 'folder-created':
        return t('resources.history.folder-created', { name: entry.subjectName, to: parent(entry.to) })
      case 'folder-renamed':
        return t('resources.history.folder-renamed', { from: place(entry, entry.from), to: place(entry, entry.to) })
      case 'folder-moved':
        return t('resources.history.folder-moved', { name: entry.subjectName, from: parent(entry.from), to: parent(entry.to) })
      default:
        return t(`resources.history.${entry.kind}` as MessageKey, { name: entry.subjectName, from: place(entry, entry.from), to: place(entry, entry.to) })
    }
  }
  const format = (value: string) => new Intl.DateTimeFormat(locale, { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(value))

  return (
    <section className="organization-history" aria-label={t('resources.history')}>
      <h3>{t('resources.history')}</h3>
      {loaded?.failure && <p role="alert" className="field-error">{loaded.failure}</p>}
      {entries.length === 0 && !loaded?.failure ? (
        <p className="upload-hint">{t('resources.historyEmpty')}</p>
      ) : (
        <ul>
          {entries.map((entry) => (
            <li key={entry.seq}>
              <div>{describe(entry)}</div>
              <div className="upload-meta">
                {entry.actorName} · <time dateTime={entry.at}>{format(entry.at)}</time>
              </div>
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}
