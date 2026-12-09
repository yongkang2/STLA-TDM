import { Alert, Button, Dropdown, Table, Tree } from 'antd'
import type { DataNode } from 'antd/es/tree'
import { useEffect, useId, useRef, useState, type DragEvent, type Key } from 'react'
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
import { FolderName } from './FolderName.tsx'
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
const defaultDataName = /^Test data( \(\d+\))?$/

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
  const [inventory, setInventory] = useState<{ folder: string | undefined; items: UploadItem[]; failed?: string[]; retrying?: boolean }>()
  const [dataVisibility, setDataVisibility] = useState<{ id: string; visible: boolean }>()
  const [revision, setRevision] = useState(0)
  const cachedFolders = useRef(new Map<string, UploadItem[]>())
  const retryFolders = useRef<Set<string> | null>(null)
  const [pickerFolder, setPickerFolder] = useState<string>()
  const [queuedFolders, setQueuedFolders] = useState<string[]>([])
  const [dragging, setDragging] = useState(false)
  const activeUpload = useRef<UploadDropTarget>(null)
  const dragDepth = useRef(0)
  const [dialog, setDialog] = useState<NameDialogSpec | null>(null)
  const [moving, setMoving] = useState<MoveSpec | null>(null)
  const [foldersOpen, setFoldersOpen] = useState(false)
  const [activeFolder, setActiveFolder] = useState<Key | null>(null)
  const [expansion, setExpansion] = useState<{ path: string; keys: Key[] }>({ path: '', keys: [] })
  const folderPanelId = useId()
  const folderToggle = useRef<HTMLButtonElement>(null)
  const folderPanel = useRef<HTMLElement>(null)
  const online = team.status === 'ready' && !team.team.offline
  const writable = canUpload && !archived && online
  const dataId = ensured ?? project?.testDataFolderId
  const selectedId = legacyOriginals ? dataId ?? undefined : folderId
  const trail = selectedId ? categoryTrail(folders, selectedId) : []
  const current = trail.at(-1)
  const path = trail.map((folder) => folder.id).join('/')
  if (expansion.path !== path) {
    setExpansion({
      path,
      keys: [...new Set([...expansion.keys, ...trail.slice(0, -1).map((folder) => folder.id)])],
    })
  }
  const canWriteHere = writable && !trail.some((n) => n.archived)
  const canDrop = canWriteHere && current !== undefined
  const loading = !inventory || inventory.folder !== selectedId
  const items = loading ? emptyItems : inventory.items
  const displayName = (node: NodeView) => {
    const defaultName = defaultDataName.exec(node.name)
    return node.id === dataId && defaultName ? t('files.testData') + (defaultName[1] ?? '') : node.name
  }
  const failedFolders = loading ? undefined : inventory.failed
  const readError = failedFolders?.length ? t('resources.folderReadFailed', {
    folders: failedFolders.map((id) => {
      const folder = folders.find((item) => item.id === id)
      return folder ? displayName(folder) : id
    }).join(', '),
  }) : undefined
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
    const folderIds = signature.split('|').filter(Boolean)
    const ids = selectedId ? [selectedId] : folderIds
    const retryOnly = retryFolders.current
    retryFolders.current = null
    const readFolder = (id: string) => {
      const cached = cachedFolders.current.get(id)
      if (retryOnly && !retryOnly.has(id) && cached) return Promise.resolve(cached)
      return listUploads(projectId, { kind: 'folder', id }, controller.signal).then((list) => {
        if (!controller.signal.aborted) cachedFolders.current.set(id, list)
        return list
      })
    }
    const dataRead = dataId && folderIds.includes(dataId) ? readFolder(dataId) : undefined
    if (dataId && dataRead) {
      void dataRead.then(
        (list) => {
          if (!controller.signal.aborted) setDataVisibility({ id: dataId, visible: list.some((item) => !item.withdrawn) })
        },
        () => {
          if (!controller.signal.aborted) setDataVisibility({ id: dataId, visible: true })
        },
      )
    }
    Promise.allSettled(ids.map((id) => id === dataId && dataRead ? dataRead : readFolder(id)))
      .then((results) => {
        if (controller.signal.aborted) return
        const failed = results.flatMap((result, index) => result.status === 'rejected' ? [ids[index]!] : [])
        const items = results.flatMap((result, index) => result.status === 'fulfilled'
          ? result.value.map((item) => ({ ...item, folderId: item.folderId ?? ids[index] }))
          : [])
        setInventory({
          folder: selectedId,
          items: [...new Map(items.filter((item) => !item.withdrawn).map((item) => [item.itemId, item])).values()],
          failed,
        })
      })
    return () => controller.abort()
  }, [projectId, selectedId, dataId, signature, revision, t])
  useEffect(() => {
    if (!foldersOpen || dialog) return
    const dismiss = (event: PointerEvent) => {
      if (!folderToggle.current?.getClientRects().length || !(event.target instanceof Node)) return
      if (folderPanel.current?.contains(event.target) || folderToggle.current.contains(event.target)) return
      setFoldersOpen(false)
    }
    document.addEventListener('pointerdown', dismiss)
    return () => document.removeEventListener('pointerdown', dismiss)
  }, [foldersOpen, dialog])
  const recoveryFolders = [...new Set(items.filter((i) => i.state === 'staging' || i.state === 'failed').map((i) => i.folderId!))]
  const retryRead = () => {
    retryFolders.current = new Set(failedFolders)
    setInventory((previous) => previous ? { ...previous, retrying: true } : previous)
    setRevision((n) => n + 1)
  }
  const uploadFolders = [...new Set([...recoveryFolders, ...queuedFolders, ...(current ? [current.id] : [])])]
  const label = (id: string) =>
    categoryTrail(folders, id)
      .map(displayName)
      .join(' / ')
  const dataFolder = folders.find((folder) => folder.id === dataId)
  const canHideDataFolder = dataFolder && dataFolder.version === 1 && defaultDataName.test(dataFolder.name)
    && !trail.some((folder) => folder.id === dataId)
    && !folders.some((folder) => folder.parentId === dataId)
    && !queuedFolders.includes(dataFolder.id)
  const dataVisibilityKnown = dataVisibility?.id === dataId
  const tree = (parent: string | null): DataNode[] =>
    folders
      .filter((n) => n.parentId === parent && (
        n.id !== dataId || !canHideDataFolder || dataVisibility?.visible
      ))
      .map((n) => {
        const name = displayName(n)
        return {
          key: n.id,
          'aria-label': name,
          title: <FolderName name={name} active={activeFolder === n.id} />,
          children: tree(n.id),
        }
      })
  // Show the initial rows together so the default folder cannot shift a row under the pointer.
  const folderTree = canHideDataFolder && !dataVisibilityKnown ? [] : tree(null)
  const closeFolders = () => {
    if (foldersOpen) folderToggle.current?.focus()
    setFoldersOpen(false)
  }
  const go = (id?: string) => {
    closeFolders()
    setPickerFolder(undefined)
    void navigate(`/resources/${projectId}${id ? `/${id}` : ''}`)
  }
  const openNewFolder = (forUpload = false) => setDialog({
    title: 'resources.newFolder',
    okText: 'catalog.create',
    note: forUpload ? 'resources.createUploadFolderNote' : undefined,
    submit: async (name: string) => {
      const folder = await createFolder(projectId, name, selectedId)
      go(folder.id)
    },
  })
  const writableFolders = folders.filter((folder) => !categoryTrail(folders, folder.id).some((part) => part.archived))
  const summaryLoading = !selectedId && (loading || (canHideDataFolder && !dataVisibilityKnown))
  const needsFirstFolder = !selectedId && !summaryLoading && !readError && !items.length && !folderTree.length
  const canStartFolderOnDrop = writable && needsFirstFolder && !dialog
  const chooseUploadFolder = () => {
    if (current) {
      setPickerFolder((previous) => previous === current.id ? undefined : current.id)
      return
    }
    if (needsFirstFolder) {
      openNewFolder(true)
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
    else if (canStartFolderOnDrop) openNewFolder(true)
  }
  const dropHint = canDrop && current
    ? t('resources.releaseToUpload', { path: [project?.name, label(current.id)].filter(Boolean).join(' / ') })
    : t(canStartFolderOnDrop ? 'resources.releaseToCreateFolder'
      : !selectedId && writable ? 'resources.selectFolderToDrop' : 'resources.uploadUnavailable')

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
      <Button ref={folderToggle} type="text" className="glass-button files-folder-toggle"
        aria-expanded={foldersOpen} aria-controls={folderPanelId}
        onClick={() => setFoldersOpen(!foldersOpen)}
        onKeyDown={(event) => { if (event.key === 'Escape' && foldersOpen) closeFolders() }}>
        <svg aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinejoin="round">
          <path d="M3.5 6.5h5l2 2h10v10h-17z" />
        </svg>
        {t('resources.folderToggle')}
      </Button>
      <nav ref={folderPanel} id={folderPanelId} className="files-tree glass-surface" aria-label={t('resources.folders')}
        data-open={foldersOpen || undefined} onKeyDown={(event) => {
          if (event.key === 'Escape' && foldersOpen) closeFolders()
        }}>
        <div className="folder-tree-toolbar">
          <strong>{t('resources.folders')}</strong>
          <div>
            <Button type="text" className="glass-button folder-tool" aria-label={t('resources.newFolder')}
              title={t('resources.newFolder')} disabled={!canWriteHere}
              onClick={() => openNewFolder()}>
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
                  submit: async (name: string) => {
                    await change('folder', projectId, current.id, { name }, current.version)
                    closeFolders()
                  },
                })}>
                <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">
                  <path d="m4 16.5-.5 4 4-.5L20 7.5l-3.5-3.5zM14.5 6l3.5 3.5" />
                </svg>
              </Button>
            )}
          </div>
        </div>
        <button type="button" className="project-file-root" aria-current={selectedId ? undefined : 'location'}
          onClick={() => go()}>
          {t('resources.root')}
        </button>
        {folderTree.length > 0 && (
          <div className="folder-tree-scroll">
            <Tree blockNode virtual={false} expandedKeys={expansion.keys}
              selectedKeys={current ? [current.id] : []}
              treeData={folderTree}
              onExpand={(keys) => setExpansion({ path, keys })}
              onActiveChange={setActiveFolder}
              onSelect={(_, { node }) => go(String(node.key))}
            />
          </div>
        )}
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
          event.dataTransfer.dropEffect = canDrop || canStartFolderOnDrop ? 'copy' : 'none'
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
          <Button type="primary"
            disabled={!canWriteHere || summaryLoading || (!current && !needsFirstFolder && !writableFolders.length)}
            onClick={chooseUploadFolder}>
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
        <div key={selectedId ?? 'summary'} role="region" aria-label={t('resources.files')} tabIndex={0}
          className="project-file-table" aria-busy={loading || inventory?.retrying || false} data-loaded={published.length > 0 || undefined}>
          {readError && published.length > 0 && (
            <Alert role="alert" type="warning" title={readError}
              action={<Button size="small" loading={inventory?.retrying} onClick={retryRead}>{t('common.retry')}</Button>} />
          )}
          {published.length === 0 ? (
            <div className="project-file-empty">
              {readError ? (
                <>
                  <span role="alert">{readError}</span>
                  <Button size="small" loading={inventory?.retrying} onClick={retryRead}>
                    {t('common.retry')}
                  </Button>
                </>
              ) : <span role="status">{t(loading ? 'common.loading' : selectedId ? 'resources.emptyFolder' : 'resources.emptyProjectFiles')}</span>}
            </div>
          ) : (
          <Table<UploadItem>
            rowKey="itemId"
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
