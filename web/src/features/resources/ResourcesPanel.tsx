import { Alert, Input, Spin } from 'antd'
import { useEffect, useState } from 'react'
import { errorMessageKey } from '../../api/errorMessages.ts'
import { searchResources, type ResourceHit } from '../../api/uploads.ts'
import { useI18n } from '../../i18n/useI18n.ts'
import { useTeam } from '../team/useTeam.ts'
import { UploadItemRow } from '../uploads/UploadItemRow.tsx'
import { UploadsSection } from '../uploads/UploadsSection.tsx'

interface Props {
  projectId: string
  folderId: string | undefined
  canUpload: boolean
  archived: boolean
}

// The resource library of one vehicle model: the files of the chosen folder, and a search by file name across all folders.
export function ResourcesPanel({ projectId, folderId, canUpload, archived }: Props) {
  const { t } = useI18n()
  const { state: team } = useTeam()
  const me = team.status === 'ready' ? team.team : undefined
  const isAdmin = me?.role === 'admin'
  const [draft, setDraft] = useState('')
  const [query, setQuery] = useState('')
  const [result, setResult] = useState<{ query: string; hits: ResourceHit[]; failure?: string }>({ query: '', hits: [] })
  const [actionFailure, setActionFailure] = useState<string>()
  const [reloadKey, setReloadKey] = useState(0)

  // Typing waits 300 ms before it searches, like the ledger filters.
  useEffect(() => {
    const timer = window.setTimeout(() => setQuery(draft.trim()), 300)
    return () => window.clearTimeout(timer)
  }, [draft])

  useEffect(() => {
    if (query === '') return
    const controller = new AbortController()
    searchResources(projectId, query, undefined, controller.signal)
      .then((found) => setResult({ query, hits: found }))
      .catch((error: unknown) => {
        if (!controller.signal.aborted) setResult({ query, hits: [], failure: t(errorMessageKey(error)) })
      })
    return () => controller.abort()
  }, [projectId, query, reloadKey, t])

  const searching = query !== ''
  const loading = searching && result.query !== query
  const { hits } = result
  const failure = actionFailure ?? (result.query === query ? result.failure : undefined)

  return (
    <div>
      <div className="resource-search">
        <Input
          allowClear
          value={draft}
          aria-label={t('resources.search')}
          placeholder={t('resources.search')}
          onChange={(event) => setDraft(event.target.value)}
        />
        <p className="upload-hint">{t('resources.searchHint')}</p>
      </div>

      {searching ? (
        <section aria-label={t('resources.search')}>
          {failure && <Alert type="error" showIcon title={failure} role="alert" style={{ margin: '12px 0' }} />}
          {loading && <Spin size="small" aria-label={t('common.loading')} />}
          {!loading && !failure && (
            <p role="status">{hits.length === 0 ? t('resources.noMatch', { q: query }) : t('resources.count', { count: hits.length })}</p>
          )}
          <ul className="upload-list">
            {hits.map((hit) => (
              <UploadItemRow
                key={hit.item.itemId}
                projectId={projectId}
                item={hit.item}
                location={hit.folderName}
                matches={hit.matches}
                canWithdraw={isAdmin || hit.item.uploadedBy === me?.memberId}
                onChanged={() => setReloadKey((k) => k + 1)}
                onFailure={setActionFailure}
              />
            ))}
          </ul>
        </section>
      ) : folderId ? (
        <>
          {archived && <Alert type="info" showIcon title={t('resources.archivedNote')} style={{ margin: '12px 0' }} />}
          <UploadsSection
            projectId={projectId}
            scope={{ kind: 'folder', id: folderId }}
            title={t('resources.files')}
            canUpload={canUpload}
            memberId={me?.memberId ?? undefined}
            isAdmin={isAdmin}
            onChanged={() => undefined}
          />
        </>
      ) : (
        <p className="setup-intro">{t('resources.chooseFolder')}</p>
      )}
    </div>
  )
}
