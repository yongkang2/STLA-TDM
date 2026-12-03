import { Alert, Button, Input, Spin, Tag } from 'antd'
import { useEffect, useState } from 'react'
import { Link } from 'react-router'
import { FolderOutlined, PlusOutlined } from '@ant-design/icons'
import { categoryTrail, type NodeView } from '../../api/catalog.ts'
import { useCatalog } from '../catalog/useCatalog.ts'
import { NameDialog, type NameDialogSpec } from '../catalog/NameDialog.tsx'
import { errorMessageKey } from '../../api/errorMessages.ts'
import { moveUpload, searchResources, type ResourceHit, type UploadItem } from '../../api/uploads.ts'
import { useI18n } from '../../i18n/useI18n.ts'
import { useTeam } from '../team/useTeam.ts'
import { UploadItemRow } from '../uploads/UploadItemRow.tsx'
import { UploadsSection } from '../uploads/UploadsSection.tsx'
import { MoveDialog, type MoveSpec } from './MoveDialog.tsx'
import { OrganizationHistory } from './OrganizationHistory.tsx'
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
  const { state: catalog, createFolder, change, moveFolder } = useCatalog()
  const project = catalog.status === 'ready' ? catalog.catalog.projects.find((item) => item.id === projectId) : undefined
  const folders = project?.folders ?? []
  const trail = folderId ? categoryTrail(folders, folderId) : []
  const current = trail.at(-1)
  const effectiveArchived = archived || trail.some((node) => node.archived)
  const writable = canUpload && !effectiveArchived && !me?.offline
  const children = folders.filter((node) => node.parentId === (folderId ?? null)).sort((a, b) => a.name.localeCompare(b.name))
  const [dialog, setDialog] = useState<NameDialogSpec | null>(null)
  const [moving, setMoving] = useState<MoveSpec | null>(null)
  const [moveVersion, setMoveVersion] = useState(0)
  const [historyVersion, setHistoryVersion] = useState(0)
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

  const pathLabel = (id: string) => categoryTrail(folders, id).map((node) => node.name).join(' / ')
  const destinations = (excluded: Set<string>, currentId: string | null, withRoot: boolean) => [
    ...(withRoot ? [{ id: null, label: t('resources.root'), current: currentId === null }] : []),
    ...folders
      .filter((node) => !node.archived && !excluded.has(node.id) && !categoryTrail(folders, node.id).some((step) => step.archived))
      .map((node) => ({ id: node.id as string | null, label: pathLabel(node.id), current: node.id === currentId }))
      .sort((a, b) => a.label.localeCompare(b.label)),
  ]
  const startFolderMove = (node: NodeView) => {
    const inside = new Set([node.id])
    for (let grew = true; grew;) {
      grew = false
      for (const folder of folders) if (folder.parentId && inside.has(folder.parentId) && !inside.has(folder.id)) { inside.add(folder.id); grew = true }
    }
    setMoving({
      title: t('resources.moveFolderTitle', { name: node.name }),
      options: destinations(inside, node.parentId, true),
      submit: (destination) => moveFolder(projectId, node.id, destination, node.version),
    })
  }
  const startItemMove = (item: UploadItem) => {
    setMoving({
      title: t('resources.moveItemTitle', { name: item.rootName }),
      options: destinations(new Set(), item.folderId ?? folderId ?? null, false),
      submit: async (destination) => {
        await moveUpload(projectId, item.itemId, destination ?? '')
        setMoveVersion((n) => n + 1)
        setHistoryVersion((n) => n + 1)
      },
    })
  }
  const startRename = (node: NodeView) =>
    setDialog({
      title: 'catalog.renameTitle',
      okText: 'catalog.save',
      initial: node.name,
      note: 'catalog.renameNote',
      submit: (name) => change('folder', projectId, node.id, { name }, node.version),
    })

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
          <RecordOriginalsView projectId={projectId} recordId={records.recordId} memberId={me?.memberId ?? undefined} isAdmin={isAdmin} onMove={writable ? startItemMove : undefined} reload={moveVersion} />
          <OrganizationHistory projectId={projectId} reload={historyVersion} catalog={catalog.status === 'ready' ? catalog.catalog : undefined} />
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
              <div className="setup-actions">
                {current && <Button onClick={() => startRename(current)}>{t('resources.renameFolder')}</Button>}
                {current && <Button onClick={() => startFolderMove(current)}>{t('resources.moveFolder')}</Button>}
                <Button
                  icon={<PlusOutlined aria-hidden="true" />}
                  onClick={() => setDialog({
                    title: 'resources.newFolder', okText: 'catalog.create',
                    submit: async (name) => { await createFolder(projectId, name, folderId) },
                  })}
                >
                  {t('resources.newFolder')}
                </Button>
              </div>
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
            key={`${projectId}/${folderId}/${moveVersion}`}
            projectId={projectId}
            scope={{ kind: 'folder', id: folderId }}
            title={t('resources.files')}
            canUpload={writable}
            memberId={me?.memberId ?? undefined}
            isAdmin={isAdmin}
            onMove={writable ? startItemMove : undefined}
            onChanged={() => setHistoryVersion((n) => n + 1)}
          /> : <p className="setup-intro">{t('resources.chooseFolder')}</p>}
          <OrganizationHistory projectId={projectId} reload={historyVersion} catalog={catalog.status === 'ready' ? catalog.catalog : undefined} />
          <NameDialog spec={dialog} onClose={() => setDialog(null)} />
        </>
      )}
      <MoveDialog spec={moving} onClose={() => setMoving(null)} />
    </div>
  )
}
