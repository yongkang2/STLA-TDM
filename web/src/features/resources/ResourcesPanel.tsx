import { Alert, Button, Dropdown, Table, Tree } from 'antd'
import type { DataNode } from 'antd/es/tree'
import { useEffect, useRef, useState, type DragEvent } from 'react'
import { Link, useNavigate } from 'react-router'
import { categoryTrail, ensureTestDataFolder, type NodeView } from '../../api/catalog.ts'
import { downloadUrl, listUploadEntries, listUploads, moveUpload, type UploadItem } from '../../api/uploads.ts'
import { errorMessageKey } from '../../api/errorMessages.ts'
import { useI18n } from '../../i18n/useI18n.ts'
import { useCatalog } from '../catalog/useCatalog.ts'
import { NameDialog, type NameDialogSpec } from '../catalog/NameDialog.tsx'
import { useTeam } from '../team/useTeam.ts'
import { UploadsSection, type UploadDropTarget } from '../uploads/UploadsSection.tsx'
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

const emptyItems: UploadItem[] = []

function hasFiles(event: DragEvent<HTMLElement>) {
  return event.dataTransfer.types.includes('Files')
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
  const [inventory, setInventory] = useState<{ folder: string | undefined; items: UploadItem[] }>()
  const [revision, setRevision] = useState(0)
  const [pickerFolder, setPickerFolder] = useState<string>()
  const [queuedFolders, setQueuedFolders] = useState<string[]>([])
  const [dragging, setDragging] = useState(false)
  const activeUpload = useRef<UploadDropTarget>(null)
  const dragDepth = useRef(0)
  const [dialog, setDialog] = useState<NameDialogSpec | null>(null)
  const [moving, setMoving] = useState<MoveSpec | null>(null)
  const online = team.status === 'ready' && !team.team.offline
  const writable = canUpload && !archived && online
  const dataId = ensured ?? project?.testDataFolderId
  const selectedId = legacyOriginals ? dataId ?? undefined : folderId
  const trail = selectedId ? categoryTrail(folders, selectedId) : []
  const current = trail.at(-1)
  const canWriteHere = writable && !trail.some((n) => n.archived)
  const canDrop = canWriteHere && current !== undefined
  const loading = !inventory || inventory.folder !== selectedId
  const items = loading ? emptyItems : inventory.items
  const published = items.filter((item) => item.state === 'published')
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
          setInventory({ folder: selectedId, items: [
            ...new Map(
              lists
                .flatMap((list, index) => list.map((i) => ({ ...i, folderId: i.folderId ?? ids[index] })))
                .filter((i) => !i.withdrawn)
                .map((i) => [i.itemId, i]),
            ).values(),
          ] })
      })
      .catch((error) => {
        if (!controller.signal.aborted) {
          setFailure(t(errorMessageKey(error)))
          setInventory({ folder: selectedId, items: [] })
        }
      })
    return () => controller.abort()
  }, [projectId, selectedId, signature, revision, t])
  const recoveryFolders = [...new Set(items.filter((i) => i.state === 'staging' || i.state === 'failed').map((i) => i.folderId!))]
  const uploadFolders = [...new Set([...recoveryFolders, ...queuedFolders, ...(current ? [current.id] : [])])]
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
    setPickerFolder(undefined)
    void navigate(`/resources/${projectId}${id ? `/${id}` : ''}`)
  }
  const writableFolders = folders.filter((folder) => !categoryTrail(folders, folder.id).some((part) => part.archived))
  const chooseUploadFolder = () => {
    if (current) {
      setPickerFolder((previous) => previous === current.id ? undefined : current.id)
      return
    }
    setMoving({
      title: t('resources.uploadDestination'),
      confirmLabel: t('resources.chooseFolder'),
      options: writableFolders.map((folder) => ({ id: folder.id, label: label(folder.id), current: false })),
      submit: async (id) => {
        if (!id) return
        setPickerFolder(id)
        await navigate(`/resources/${projectId}/${id}`)
      },
    })
  }

  const resetDrag = () => {
    dragDepth.current = 0
    setDragging(false)
  }
  const acceptDrop = (event: DragEvent<HTMLElement>) => {
    if (!hasFiles(event)) return
    event.preventDefault()
    resetDrag()
    if (canDrop) activeUpload.current?.drop(event.dataTransfer)
  }
  const dropHint = canDrop && current
    ? t('resources.releaseToUpload', { path: [project?.name, label(current.id)].filter(Boolean).join(' / ') })
    : t(!selectedId && writable ? 'resources.selectFolderToDrop' : 'resources.uploadUnavailable')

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
        <div className="folder-tree-toolbar">
          <strong>{t('resources.folders')}</strong>
          <div>
            <Button type="text" className="glass-button folder-tool" aria-label={t('resources.newFolder')}
              title={t('resources.newFolder')} disabled={!canWriteHere}
              onClick={() => setDialog({
                title: 'resources.newFolder',
                okText: 'catalog.create',
                submit: async (name: string) => { await createFolder(projectId, name, selectedId) },
              })}>
              <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">
                <path d="M3.5 6.5h5l2 2h10v10h-17zM12 11v5m-2.5-2.5h5" />
              </svg>
            </Button>
            {current && (
              <Button type="text" className="glass-button folder-tool" aria-label={t('resources.renameFolder')}
                title={t('resources.renameFolder')} disabled={!canWriteHere}
                onClick={() => setDialog({
                  title: 'catalog.renameTitle',
                  okText: 'catalog.save',
                  initial: current.name,
                  submit: (name: string) => change('folder', projectId, current.id, { name }, current.version),
                })}>
                <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">
                  <path d="m4 16.5-.5 4 4-.5L20 7.5l-3.5-3.5zM14.5 6l3.5 3.5" />
                </svg>
              </Button>
            )}
          </div>
        </div>
        <Tree
          blockNode
          defaultExpandAll
          key={signature}
          selectedKeys={[selectedId ?? 'root']}
          treeData={[{ key: 'root', title: t('resources.root'), children: tree(null) }]}
          onSelect={([key]) => { if (key !== undefined) go(key === 'root' ? undefined : String(key)) }}
        />
      </nav>
      <section className="files-content" aria-label={t('project.files')}
        data-file-drop={dragging ? (canDrop ? 'ready' : 'blocked') : undefined}
        onDragEnter={(event) => {
          if (!hasFiles(event)) return
          event.preventDefault()
          dragDepth.current++
          setDragging(true)
        }}
        onDragOver={(event) => {
          if (!hasFiles(event)) return
          event.preventDefault()
          event.dataTransfer.dropEffect = canDrop ? 'copy' : 'none'
        }}
        onDragLeave={() => { if (--dragDepth.current <= 0) resetDrag() }}
        onDrop={acceptDrop}>
        <div className="resource-heading">
          <nav aria-label={t('resources.path')} className="resource-path">
            {current
              ? <Link to={`/resources/${projectId}`} onClick={() => setPickerFolder(undefined)}>{t('resources.root')}</Link>
              : <strong aria-current="location">{t('resources.root')}</strong>}
            {trail.map((n) => (
              <span key={n.id}>
                {' '}
                /{' '}
                {n.id === current?.id
                  ? <strong aria-current="location">{displayName(n)}</strong>
                  : <Link to={`/resources/${projectId}/${n.id}`} onClick={() => setPickerFolder(undefined)}>{displayName(n)}</Link>}
              </span>
            ))}
          </nav>
          <Button type="primary" disabled={!canWriteHere || (!current && !writableFolders.length)} onClick={chooseUploadFolder}>
            {t('uploads.addFiles')}
          </Button>
        </div>
        {dragging && <div className="file-drop-hint" role="status">{dropHint}</div>}
        {failure && <Alert role="alert" type="error" title={failure} />}
        {archived && <Alert type="info" title={t('resources.archivedNote')} />}
        {uploadFolders.map((id) => (
          <div key={id} hidden={selectedId !== undefined && selectedId !== id}>
            <UploadsSection
              projectId={projectId}
              scope={{ kind: 'folder', id }}
              title={selectedId ? undefined : t('resources.inFolder', { name: label(id) })}
              showPicker={pickerFolder === id && current?.id === id}
              canUpload={writable && writableFolders.some((folder) => folder.id === id)}
              memberId={team.status === 'ready' ? (team.team.memberId ?? undefined) : undefined}
              isAdmin={false}
              hideItems
              listedItems={items.filter((item) => item.folderId === id)}
              dropRef={current?.id === id ? activeUpload : undefined}
              onQueued={() => setQueuedFolders((previous) => previous.includes(id) ? previous : [...previous, id])}
              onChanged={() => setRevision((n) => n + 1)}
            />
          </div>
        ))}
        <div role="region" aria-label={t('resources.files')} tabIndex={0} className="project-file-table">
          {!loading && published.length === 0 ? <p className="project-file-empty">
            {t(selectedId ? 'resources.emptyFolder' : 'resources.emptyProjectFiles')}
          </p> : (
          <Table<UploadItem>
            rowKey="itemId"
            loading={loading}
            dataSource={published}
            scroll={{ x: selectedId ? 640 : 760 }}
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
              ...(selectedId ? [] : [{
                title: t('resources.containingFolder'),
                key: 'folder',
                render: (_: unknown, item: UploadItem) => {
                  const id = item.folderId
                  const path = id && label(id)
                  return id && path ? <Link to={`/resources/${projectId}/${id}`}>{path}</Link> : '—'
                },
              }]),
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
                          disabled: !writable || !item.folderId || !writableFolders.some((folder) => folder.id === item.folderId),
                          onClick: () =>
                            setMoving({
                              title: t('resources.moveItemTitle', { name: item.rootName }),
                              note: t('resources.moveNote'),
                              options: writableFolders.map((n) => ({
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
                    <Button type="text" className="glass-button file-row-actions"
                      aria-label={t('files.actions') + ': ' + item.rootName}>···</Button>
                  </Dropdown>
                ),
              },
            ]}
          />)}
        </div>
      </section>
      <NameDialog spec={dialog} onClose={() => setDialog(null)} />
      <MoveDialog spec={moving} onClose={() => setMoving(null)} />
    </div>
  )
}
