import { Alert, Button, Dropdown, Table, Tree } from 'antd'
import type { DataNode } from 'antd/es/tree'
import { useEffect, useState } from 'react'
import { Link, useNavigate } from 'react-router'
import { categoryTrail, ensureTestDataFolder, type NodeView } from '../../api/catalog.ts'
import { downloadUrl, listUploadEntries, listUploads, moveUpload, type UploadItem } from '../../api/uploads.ts'
import { errorMessageKey } from '../../api/errorMessages.ts'
import { useI18n } from '../../i18n/useI18n.ts'
import { useCatalog } from '../catalog/useCatalog.ts'
import { NameDialog, type NameDialogSpec } from '../catalog/NameDialog.tsx'
import { useTeam } from '../team/useTeam.ts'
import { UploadsSection } from '../uploads/UploadsSection.tsx'
import { formatBytes } from '../uploads/collect.ts'
import { MoveDialog, type MoveSpec } from './MoveDialog.tsx'
import './resources.css'

interface Props {
  projectId: string
  folderId?: string
  legacyOriginals?: boolean
  canUpload: boolean
  archived: boolean
}

export function ResourcesPanel({ projectId, folderId, legacyOriginals, canUpload, archived }: Props) {
  const { t, locale } = useI18n()
  const { state, retry, createFolder, change } = useCatalog()
  const { state: team } = useTeam()
  const navigate = useNavigate()
  const project = state.status === 'ready' ? state.catalog.projects.find((p) => p.id === projectId) : undefined
  const folders = project?.folders ?? []
  const [ensured, setEnsured] = useState<string>()
  const [failure, setFailure] = useState<string>()
  const [items, setItems] = useState<UploadItem[]>([])
  const [loading, setLoading] = useState(true)
  const [revision, setRevision] = useState(0)
  const [uploadOpen, setUploadOpen] = useState(false)
  const [dialog, setDialog] = useState<NameDialogSpec | null>(null)
  const [moving, setMoving] = useState<MoveSpec | null>(null)
  const online = team.status === 'ready' && !team.team.offline
  const writable = canUpload && !archived && online
  const dataId = ensured ?? project?.testDataFolderId
  const selectedId = legacyOriginals ? dataId : folderId
  const trail = selectedId ? categoryTrail(folders, selectedId) : []
  const current = trail.at(-1)
  const canWriteHere = writable && !trail.some((n) => n.archived)
  useEffect(() => {
    if (legacyOriginals && dataId) void navigate(`/resources/${projectId}/${dataId}`, { replace: true })
  }, [legacyOriginals, dataId, projectId, navigate])
  const signature = folders.map((n) => n.id).join('|')
  useEffect(() => {
    if (!writable) return
    let cancelled = false
    ensureTestDataFolder(projectId)
      .then((node) => {
        if (cancelled) return
        setEnsured(node.id)
        if (!signature.split('|').includes(node.id)) retry()
      })
      .catch((error) => {
        if (!cancelled) setFailure(t(errorMessageKey(error)))
      })
    return () => {
      cancelled = true
    }
  }, [projectId, writable, signature, retry, t])
  useEffect(() => {
    const controller = new AbortController()
    const ids = selectedId ? [selectedId] : signature.split('|').filter(Boolean)
    Promise.all(ids.map((id) => listUploads(projectId, { kind: 'folder', id }, controller.signal)))
      .then((lists) => {
        if (!controller.signal.aborted)
          setItems([
            ...new Map(
              lists
                .flatMap((list, index) => list.map((i) => ({ ...i, folderId: i.folderId ?? ids[index] })))
                .filter((i) => !i.withdrawn)
                .map((i) => [i.itemId, i]),
            ).values(),
          ])
      })
      .catch((error) => {
        if (!controller.signal.aborted) setFailure(t(errorMessageKey(error)))
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false)
      })
    return () => controller.abort()
  }, [projectId, selectedId, signature, revision, t])
  const recoveryFolders = [...new Set(items.filter((i) => i.state === 'staging' || i.state === 'failed').map((i) => i.folderId!))]
  const uploadFolders = [...new Set([...recoveryFolders, ...(uploadOpen && selectedId ? [selectedId] : [])])]
  const displayName = (node: NodeView) => {
    const defaultName = /^Test data( \(\d+\))?$/.exec(node.name)
    return node.id === dataId && defaultName ? t('files.testData') + (defaultName[1] ?? '') : node.name
  }
  const label = (id: string) =>
    categoryTrail(folders, id)
      .map(displayName)
      .join(' / ')
  const tree = (parent: string | null): DataNode[] =>
    folders
      .filter((n) => n.parentId === parent)
      .map((n) => ({
        key: n.id,
        title: displayName(n),
        children: tree(n.id),
      }))
  const go = (id?: string) => {
    setUploadOpen(false)
    void navigate(`/resources/${projectId}${id ? `/${id}` : ''}`)
  }
  const download = async (item: UploadItem) => {
    try {
      await listUploadEntries(projectId, item.itemId)
      const a = document.createElement('a')
      a.href = downloadUrl(projectId, item.itemId)
      a.download = ''
      document.body.append(a)
      a.click()
      a.remove()
    } catch (error) {
      setFailure(t(errorMessageKey(error)))
    }
  }
  return (
    <div className="project-files">
      <nav className="files-tree" aria-label={t('resources.folders')}>
        <Tree
          blockNode
          defaultExpandAll
          key={signature}
          selectedKeys={[selectedId ?? 'root']}
          treeData={[{ key: 'root', title: t('resources.root'), children: tree(null) }]}
          onSelect={([key]) => { if (key !== undefined) go(key === 'root' ? undefined : String(key)) }}
        />
      </nav>
      <section className="files-content" aria-label={t('project.files')}>
        <div className="resource-heading">
          <nav aria-label={t('resources.path')} className="resource-path">
            <Link to={`/resources/${projectId}`}>{t('resources.root')}</Link>
            {trail.map((n) => (
              <span key={n.id}>
                {' '}
                /{' '}
                <Link to={`/resources/${projectId}/${n.id}`}>
                  {displayName(n)}
                </Link>
              </span>
            ))}
          </nav>
          {current && (
            <Button
              disabled={!canWriteHere}
              onClick={() =>
                setDialog({
                  title: 'catalog.renameTitle',
                  okText: 'catalog.save',
                  initial: current.name,
                  submit: (name) => change('folder', projectId, current.id, { name }, current.version),
                })
              }
            >
              {t('resources.renameFolder')}
            </Button>
          )}
        </div>
        <div className="files-actions">
          <h2>{t('resources.files')}</h2>
          <Button
            disabled={!canWriteHere}
            onClick={() =>
              setDialog({
                title: 'resources.newFolder',
                okText: 'catalog.create',
                submit: async (name) => {
                  await createFolder(projectId, name, selectedId ?? undefined)
                },
              })
            }
          >
            {t('resources.newFolder')}
          </Button>
          <Button
            type="primary"
            disabled={!canWriteHere || (!selectedId && !dataId)}
            onClick={() => {
              if (!selectedId && dataId) void navigate(`/resources/${projectId}/${dataId}`)
              setUploadOpen(!uploadOpen)
            }}
          >
            {t('uploads.addFiles')}
          </Button>
        </div>
        {failure && <Alert role="alert" type="error" title={failure} />}
        {archived && <Alert type="info" title={t('resources.archivedNote')} />}
        <ul className="resource-folders">
          {folders
            .filter((n) => n.parentId === (selectedId ?? null))
            .map((n) => (
              <li key={n.id}>
                <Link to={`/resources/${projectId}/${n.id}`} onClick={() => setUploadOpen(false)}>
                  <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.65"><path d="M3 7V5h6l2 3h10v11H3z" /></svg>
                  <span>{displayName(n)}</span>
                </Link>
              </li>
            ))}
        </ul>
        {uploadFolders.map((id) => (
          <UploadsSection
            key={id}
            projectId={projectId}
            scope={{ kind: 'folder', id }}
            showPicker={uploadOpen && selectedId === id}
            canUpload={writable && !categoryTrail(folders, id).some((n) => n.archived)}
            memberId={team.status === 'ready' ? (team.team.memberId ?? undefined) : undefined}
            isAdmin={false}
            hideItems
            onChanged={() => setRevision((n) => n + 1)}
          />
        ))}
        <div role="region" aria-label={t('resources.files')} tabIndex={0} style={{ overflowX: 'auto' }}>
          <Table<UploadItem>
            rowKey="itemId"
            loading={loading}
            dataSource={items.filter((i) => i.state === 'published')}
            scroll={{ x: 640 }}
            pagination={{ hideOnSinglePage: true, pageSize: 25 }}
            columns={[
              {
                title: t('uploads.fileName'),
                dataIndex: 'rootName',
                rowScope: 'row',
                render: (name, item) => (
                  <>
                    <span>{name}</span>
                    {item.recordId && (
                      <div>
                        <Link to={`/experiments/${projectId}?test=${item.recordId}`}>{t('resources.openRecord')}</Link>
                      </div>
                    )}
                  </>
                ),
              },
              { title: t('files.size'), render: (_, item) => formatBytes(item.byteSize) },
              { title: t('files.uploader'), dataIndex: 'uploadedByName' },
              {
                title: t('files.time'),
                render: (_, item) =>
                  new Intl.DateTimeFormat(locale, { dateStyle: 'medium', timeStyle: 'short' }).format(
                    new Date(item.uploadedAt),
                  ),
              },
              {
                title: t('files.actions'),
                render: (_, item) => (
                  <Dropdown
                    trigger={['click']}
                    menu={{
                      items: [
                        {
                          key: 'move',
                          label: t('resources.move'),
                          disabled: !canWriteHere,
                          onClick: () =>
                            setMoving({
                              title: t('resources.moveItemTitle', { name: item.rootName }),
                              options: folders
                                .filter((n) => !categoryTrail(folders, n.id).some((p) => p.archived))
                                .map((n) => ({
                                  id: n.id,
                                  label: label(n.id),
                                  current: n.id === (item.folderId ?? (item.recordId ? dataId : selectedId)),
                                })),
                              submit: async (destination) => {
                                await moveUpload(projectId, item.itemId, destination!)
                                setRevision((n) => n + 1)
                              },
                            }),
                        },
                        { key: 'download', label: t('uploads.download'), onClick: () => void download(item) },
                      ],
                    }}
                  >
                    <Button aria-label={t('files.actions') + ': ' + item.rootName}>···</Button>
                  </Dropdown>
                ),
              },
            ]}
          />
        </div>
      </section>
      <NameDialog spec={dialog} onClose={() => setDialog(null)} />
      <MoveDialog spec={moving} onClose={() => setMoving(null)} />
    </div>
  )
}
