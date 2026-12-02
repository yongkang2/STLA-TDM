import { Alert, Button, Input, Spin, Tag } from 'antd'
import { useEffect, useState } from 'react'
import { Link } from 'react-router'
import { FolderOutlined, PlusOutlined } from '@ant-design/icons'
import { categoryTrail } from '../../api/catalog.ts'
import { useCatalog } from '../catalog/useCatalog.ts'
import { NameDialog } from '../catalog/NameDialog.tsx'
import { errorMessageKey } from '../../api/errorMessages.ts'
import { searchResources, type ResourceHit } from '../../api/uploads.ts'
import { useI18n } from '../../i18n/useI18n.ts'
import { useTeam } from '../team/useTeam.ts'
import { UploadItemRow } from '../uploads/UploadItemRow.tsx'
import { UploadsSection } from '../uploads/UploadsSection.tsx'
import { RecordOriginalsView } from './RecordOriginalsView.tsx'
import './resources.css'

interface Props {
  projectId: string
  folderId: string | undefined
  // Shows the originals attached to test records instead of a folder; recordId narrows them to one record.
  records?: { recordId: string | undefined }
  canUpload: boolean
  archived: boolean
}

// Project materials have their own nested folders and share the existing original-file transfer controls.
export function ResourcesPanel({ projectId, folderId, records, canUpload, archived }: Props) {
  const { t } = useI18n()
  const { state: team } = useTeam()
  const me = team.status === 'ready' ? team.team : undefined
  const { state: catalog, createFolder } = useCatalog()
  const project = catalog.status === 'ready' ? catalog.catalog.projects.find((item) => item.id === projectId) : undefined
  const folders = project?.folders ?? []
  const trail = folderId ? categoryTrail(folders, folderId) : []
  const effectiveArchived = archived || trail.some((node) => node.archived)
  const writable = canUpload && !effectiveArchived && !me?.offline
  const children = folders.filter((node) => node.parentId === (folderId ?? null)).sort((a, b) => a.name.localeCompare(b.name))
  const [naming, setNaming] = useState(false)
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
      <search className="resource-search">
        <Input
          allowClear
          value={draft}
          aria-label={t('resources.search')}
          placeholder={t('resources.search')}
          onChange={(event) => setDraft(event.target.value)}
        />
        <p className="upload-hint">{t('resources.searchHint')}</p>
      </search>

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
      ) : records ? (
        <>
          <nav aria-label={t('resources.path')} className="resource-path">
            <Link to={`/resources/${projectId}`}>{t('resources.root')}</Link>
            <span aria-hidden="true"> / </span>
            <Link to={`/resources/${projectId}/records`} aria-current="page">{t('resources.recordOriginals')}</Link>
          </nav>
          <RecordOriginalsView projectId={projectId} recordId={records.recordId} memberId={me?.memberId ?? undefined} isAdmin={isAdmin} />
        </>
      ) : folderId && !folders.some((node) => node.id === folderId) ? (
        <Alert type="error" showIcon title={t('error.not-found')} role="alert" />
      ) : (
        <>
          <div className="resource-heading">
            <nav aria-label={t('resources.path')} className="resource-path">
              <Link to={`/resources/${projectId}`}>{t('resources.root')}</Link>
              {trail.map((node) => (
                <span key={node.id}>
                  <span aria-hidden="true"> / </span>
                  <Link to={`/resources/${projectId}/${node.id}`} aria-current={node.id === folderId ? 'page' : undefined}>{node.name}</Link>
                </span>
              ))}
            </nav>
            {writable && (
              <Button icon={<PlusOutlined aria-hidden="true" />} onClick={() => setNaming(true)}>{t('resources.newFolder')}</Button>
            )}
          </div>
          <nav aria-label={t('resources.folders')}>
            {!folderId && <p><Link to={`/resources/${projectId}/records`}><FolderOutlined aria-hidden="true" /> <span>{t('resources.recordOriginals')}</span></Link></p>}
            {children.length === 0 ? <p role="status" aria-label={t('resources.contents')} className="upload-hint">{t('resources.noSubfolders')}</p> : (
              <ul className="resource-folders">
                {children.map((node) => (
                  <li key={node.id}>
                    <Link to={`/resources/${projectId}/${node.id}`}>
                      <FolderOutlined aria-hidden="true" />
                      <span>{node.name}</span>
                      {node.archived && <Tag>{t('catalog.archivedTag')}</Tag>}
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </nav>
          {effectiveArchived && <Alert type="info" showIcon title={t('resources.archivedNote')} style={{ margin: '12px 0' }} />}
          {folderId ? <UploadsSection
            key={`${projectId}/${folderId}`}
            projectId={projectId}
            scope={{ kind: 'folder', id: folderId }}
            title={t('resources.files')}
            canUpload={writable}
            memberId={me?.memberId ?? undefined}
            isAdmin={isAdmin}
            onChanged={() => undefined}
          /> : <p className="setup-intro">{t('resources.chooseFolder')}</p>}
          <NameDialog spec={naming ? {
            title: 'resources.newFolder', okText: 'catalog.create',
            submit: async (name) => { await createFolder(projectId, name, folderId) },
          } : null} onClose={() => setNaming(false)} />
        </>
      )}
    </div>
  )
}
