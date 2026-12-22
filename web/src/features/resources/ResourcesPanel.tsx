import { EmptyState } from '../../app/EmptyState.tsx'
import { Action } from '../../app/Action.tsx'
import { Table, Tree } from 'antd'
import { StatusAlert as Alert } from '../../app/StatusAlert.tsx'
import { ActionMenu, MenuIcon } from '../../app/ContextMenu.tsx'
import { useContextMenu } from '../../app/useContextMenu.tsx'
import { useTableOverflow } from '../../app/TableOverflow.tsx'
import { InlineTip } from '../../app/InlineTip.tsx'
import { Material } from '../../app/Material.tsx'
import { markTipRead, readOpenFolders, rememberOpenFolders } from '../../app/preferences.ts'
import type { DataNode } from 'antd/es/tree'
import { useEffect, useId, useRef, useState, type DragEvent, type Key } from 'react'
import { Link, useNavigate } from 'react-router'
import { categoryTrail } from '../../api/catalog.ts'
import { readViewCache, writeViewCache } from '../../app/viewCache.ts'
import { downloadItems } from '../uploads/download.ts'
import { PreviewFileName } from '../uploads/PreviewFileName.tsx'
import { listUploads, moveUpload, type UploadItem } from '../../api/uploads.ts'
import { MiddleName, ResizableHeaderCell, SortHeader } from '../../app/TableColumns.tsx'
import { headerCell, nextSort, useResizableColumns, type SortState } from '../../app/columnSizing.ts'
import { errorMessageKey } from '../../api/errorMessages.ts'
import { useListMotion } from '../../app/motion.ts'
import { useI18n } from '../../i18n/useI18n.ts'
import { useCatalog } from '../catalog/useCatalog.ts'
import { NameDialog, type NameDialogSpec } from '../catalog/NameDialog.tsx'
import { useTeam } from '../team/useTeam.ts'
import { UploadsSection, type UploadDropTarget } from '../uploads/UploadsSection.tsx'
import { formatBytes } from '../uploads/collect.ts'
import { FolderName } from './FolderName.tsx'
import { FolderBreadcrumb } from './FolderBreadcrumb.tsx'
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
const filePageSize = 25

type FileColumn = 'name' | 'folder' | 'size' | 'uploader' | 'time'
const fileLimits: Record<string, [number, number]> = { name: [180, 560], folder: [120, 360], size: [80, 160], uploader: [100, 220], time: [140, 240], actions: [56, 120] }
const fileWidths: Record<FileColumn | 'actions', number> = { name: 210, folder: 148, size: 90, uploader: 112, time: 164, actions: 56 }

function hasFiles(event: DragEvent<HTMLElement>) {
  return event.dataTransfer.types.includes('Files')
}

export function ResourcesPanel({ projectId, folderId, legacyOriginals, canUpload, archived }: Props) {
  const { t, locale } = useI18n()
  const contextMenu = useContextMenu()
  const { state, createFolder, change } = useCatalog()
  const { state: team } = useTeam()
  const navigate = useNavigate()
  const project = state.status === 'ready' ? state.catalog.projects.find((p) => p.id === projectId) : undefined
  // Record originals live in the project's test-data folder, which belongs to the registration, not to Project files.
  const dataId = project?.testDataFolderId ?? undefined
  const folders = (project?.folders ?? []).filter((folder) => folder.id !== dataId)
  const [failure, setFailure] = useState<string>()
  const [inventory, setInventory] = useState<{ folder: string | undefined; items: UploadItem[]; failed?: string[]; retrying?: boolean }>()
  const [revision, setRevision] = useState(0)
  const tableBox = useRef<HTMLDivElement>(null)
  useTableOverflow(tableBox, inventory)
  const cachedFolders = useRef(new Map<string, UploadItem[]>())
  const retryFolders = useRef<Set<string> | null>(null)
  const [pickerFolder, setPickerFolder] = useState<string>()
  const [queuedFolders, setQueuedFolders] = useState<string[]>([])
  const [dragging, setDragging] = useState(false)
  const [dragCount, setDragCount] = useState(1)
  const activeUpload = useRef<UploadDropTarget>(null)
  const dragDepth = useRef(0)
  const [dialog, setDialog] = useState<NameDialogSpec | null>(null)
  const [moving, setMoving] = useState<MoveSpec | null>(null)
  const [selection, setSelection] = useState<{ folder: string | undefined; ids: string[] }>({ folder: undefined, ids: [] })
  const [downloading, setDownloading] = useState(false)
  const [foldersOpen, setFoldersOpen] = useState(false)
  const [fileSort, setFileSort] = useState<SortState<FileColumn>>()
  const [filePage, setFilePage] = useState(1)
  const columns = useResizableColumns('files', fileWidths, fileLimits)
  const [activeFolder, setActiveFolder] = useState<Key | null>(null)
  const [expansion, setExpansion] = useState<{ path: string; keys: Key[]; direction?: string }>(() => ({ path: '', keys: readOpenFolders(projectId) }))
  const folderPanelId = useId()
  const folderToggle = useRef<HTMLButtonElement>(null)
  const folderPanel = useRef<HTMLElement>(null)
  const online = team.status === 'ready' && !team.team.offline
  const writable = canUpload && !archived && online
  const hiddenRoute = legacyOriginals || (folderId !== undefined && folderId === dataId)
  const selectedId = hiddenRoute ? undefined : folderId
  useListMotion(tableBox, `/${selectedId ?? ''}`, `${fileSort?.key ?? ''}${fileSort?.order ?? ''}`)
  const folderView = useRef<HTMLDivElement>(null)
  const trail = selectedId ? categoryTrail(folders, selectedId) : []
  const current = trail.at(-1)
  const path = trail.map((folder) => folder.id).join('/')
  if (expansion.path !== path) {
    setFilePage(1)
    setExpansion({
      path,
      direction: !path || expansion.path.startsWith(path + '/') ? 'back' : 'forward',
      keys: [...new Set([...expansion.keys, ...trail.slice(0, -1).map((folder) => folder.id)])],
    })
  }
  const canWriteHere = writable && !trail.some((n) => n.archived)
  const canDrop = canWriteHere && current !== undefined
  const loading = !inventory || inventory.folder !== selectedId
  const filesKey = `files/${projectId}/${selectedId ?? ''}`
  // Earlier data of a folder already viewed stays on screen with an "Updating…" note while the new data loads (VD-071).
  const earlier = loading ? readViewCache<{ items: UploadItem[] }>(filesKey) : undefined
  const items = loading ? (earlier?.items ?? emptyItems) : inventory.items
  const failedFolders = loading ? undefined : inventory.failed
  const readError = failedFolders?.length ? t('resources.folderReadFailed', {
    folders: failedFolders.map((id) => folders.find((item) => item.id === id)?.name ?? id).join(', '),
  }) : undefined
  // A verified upload that is not yet published to the shared drive stays listed and is tagged (VD-065).
  const published = items.filter((item) => item.state === 'published' || item.state === 'ready')
  const chosen = selection.folder === selectedId ? published.filter((item) => selection.ids.includes(item.itemId)) : []
  useEffect(() => {
    if (hiddenRoute && project) void navigate(`/resources/${projectId}`, { replace: true })
  }, [hiddenRoute, project, projectId, navigate])
  const signature = folders.map((n) => n.id).join('|')
  useEffect(() => {
    // Only folders that still exist are remembered, so a deleted folder cannot leave a stale entry.
    if (signature === '') return
    const existing = new Set(signature.split('|'))
    rememberOpenFolders(projectId, expansion.keys.map(String).filter((key) => existing.has(key)))
  }, [projectId, signature, expansion.keys])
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
    Promise.allSettled(ids.map(readFolder))
      .then((results) => {
        if (controller.signal.aborted) return
        const failed = results.flatMap((result, index) => result.status === 'rejected' ? [ids[index]!] : [])
        const items = results.flatMap((result, index) => result.status === 'fulfilled'
          ? result.value.map((item) => ({ ...item, folderId: item.folderId ?? ids[index] }))
          : [])
        writeViewCache(filesKey, { items: [...new Map(items.filter((item) => !item.withdrawn).map((item) => [item.itemId, item])).values()] })
        setInventory({
          folder: selectedId,
          items: [...new Map(items.filter((item) => !item.withdrawn).map((item) => [item.itemId, item])).values()],
          failed,
        })
      })
    return () => controller.abort()
  }, [projectId, selectedId, signature, revision, filesKey, t])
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
      .map((folder) => folder.name)
      .join(' / ')
  const compare = (a: UploadItem, b: UploadItem, key: FileColumn) => {
    const text = (x: string, y: string) => x.localeCompare(y, locale, { numeric: true, sensitivity: 'base' })
    switch (key) {
      case 'name': return text(a.rootName, b.rootName)
      case 'folder': return text(a.folderId ? label(a.folderId) : '', b.folderId ? label(b.folderId) : '')
      case 'size': return a.byteSize - b.byteSize
      case 'uploader': return text(a.uploadedByName ?? '', b.uploadedByName ?? '')
      case 'time': return Date.parse(a.uploadedAt) - Date.parse(b.uploadedAt)
    }
  }
  const shown = fileSort
    ? [...published].sort((a, b) => (fileSort.order === 'ascend' ? 1 : -1) * compare(a, b, fileSort.key))
    : published
  const clearSelection = () => {
    const table = folderView.current
    const first = table?.querySelector<HTMLElement>('tr.ant-table-row-selected')
    setSelection({ folder: selectedId, ids: [] })
    const target = first ?? table
    target?.focus({ preventScroll: true })
  }
  const changeFileSort = (key: FileColumn) => {
    setFileSort((current) => nextSort(current, key))
    setFilePage(1)
  }
  const fileColumn = (key: FileColumn, title: string) => ({
    key,
    title: <SortHeader label={title} order={fileSort?.key === key ? fileSort.order : undefined} onSort={() => changeFileSort(key)} onNudge={(delta) => columns.nudge(key, delta)} />,
    width: columns.width(key),
    onHeaderCell: () => headerCell(columns.resize(key), fileSort?.key === key ? fileSort.order : undefined),
  })
  const tree = (parent: string | null): DataNode[] =>
    folders
      .filter((n) => n.parentId === parent)
      .map((n) => ({
        key: n.id,
        'aria-label': n.name,
        title: <FolderName name={n.name} active={activeFolder === n.id} />,
        children: tree(n.id),
      }))
  const folderTree = tree(null)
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
  const canMoveItem = (item: UploadItem) => writable && Boolean(item.folderId) && writableFolders.some((folder) => folder.id === item.folderId)
  const moveBlocked = chosen.length > 0 && !chosen.every(canMoveItem)
  const folderCreator = async (name: string, parentId: string | null) => (await createFolder(projectId, name, parentId ?? undefined)).id
  const summaryLoading = !selectedId && loading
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
      createFolder: folderCreator,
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
    if (canDrop || canStartFolderOnDrop) markTipRead('drop')
    if (canDrop) activeUpload.current?.drop(event.dataTransfer)
    else if (canStartFolderOnDrop) openNewFolder(true)
  }
  const blockedReason = !online ? 'resources.uploadUnavailable'
    : archived || trail.some((n) => n.archived) ? 'resources.dropArchived'
      : !canUpload ? 'resources.dropReadOnly'
        : !selectedId ? 'resources.selectFolderToDrop' : 'resources.uploadUnavailable'
  // A control that cannot run for a lasting reason stays focusable and says why in text beside it.
  const addReason = canWriteHere ? undefined : blockedReason
  const dropHint = canDrop
    ? t(dragCount === 1 ? 'resources.releaseToAddOne' : 'resources.releaseToAdd', { count: dragCount })
    : t(canStartFolderOnDrop ? 'resources.releaseToCreateFolder' : blockedReason)

  const download = async (items: UploadItem[]) => {
    setDownloading(true)
    try {
      const unavailable = await downloadItems(projectId, items)
      if (unavailable.length) setFailure(t('uploads.batchUnavailable', { names: unavailable.join(', ') }))
    } catch (error) {
      setFailure(t(errorMessageKey(error)))
    } finally {
      setDownloading(false)
    }
  }
  const moveChosen = () => setMoving({
    title: t('resources.moveSelectedTitle', { count: chosen.length }),
    note: t('resources.moveNote'),
    options: writableFolders.map((n) => ({ id: n.id, label: label(n.id), current: chosen.every((item) => n.id === item.folderId) })),
    createFolder: folderCreator,
    submit: async (destination) => {
      for (const item of chosen) await moveUpload(projectId, item.itemId, destination!)
      setSelection({ folder: selectedId, ids: [] })
      setRevision((n) => n + 1)
    },
  })
  const fileActions = (item: UploadItem) => [
    { key: 'move', icon: <MenuIcon action="move" />, label: <>{t('resources.move')}…{(!writable || !item.folderId || !writableFolders.some((folder) => folder.id === item.folderId)) && <small className="disabled-reason">{t('resources.moveBlocked')}</small>}</>,
      disabled: !writable || !item.folderId || !writableFolders.some((folder) => folder.id === item.folderId),
      onClick: () => setMoving({ title: t('resources.moveItemTitle', { name: item.rootName }), note: t('resources.moveNote'),
        options: writableFolders.map((n) => ({ id: n.id, label: label(n.id), current: n.id === item.folderId })), createFolder: folderCreator,
        submit: async (destination) => { await moveUpload(projectId, item.itemId, destination!); setRevision((n) => n + 1) } }) },
    { key: 'download', icon: <MenuIcon action="download" />, label: t('uploads.download'), onClick: () => void download([item]) },
  ]

  return (
    <div className="project-files">
      <Action intent="utility" size="small" ref={folderToggle} className="files-folder-toggle"
        aria-expanded={foldersOpen} aria-controls={folderPanelId}
        onClick={() => setFoldersOpen(!foldersOpen)}
        onKeyDown={(event) => { if (event.key === 'Escape' && foldersOpen) closeFolders() }}>
        <svg aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.65" strokeLinejoin="round">
          <path d="M3.5 6.5h5l2 2h10v10h-17z" />
        </svg>
        {t('resources.folderToggle')}
      </Action>
      <nav ref={folderPanel} id={folderPanelId} className="files-tree glass-surface" aria-label={t('resources.folders')}
        data-open={foldersOpen || undefined} onKeyDown={(event) => {
          if (event.key === 'Escape' && foldersOpen) closeFolders()
        }}>
        <div className="folder-tree-toolbar">
          <strong>{t('resources.folders')}</strong>
          <div>
            <Action intent="icon" className="folder-tool" aria-label={t('resources.newFolder')}
              title={t('resources.newFolder')} disabled={!canWriteHere}
              onClick={() => openNewFolder()}>
              <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.65" strokeLinecap="round" strokeLinejoin="round">
                <path d="M3.5 6.5h5l2 2h10v10h-17zM12 11v5m-2.5-2.5h5" />
              </svg>
            </Action>
            {current && (
              <Action intent="icon" className="folder-tool" aria-label={t('resources.renameFolder')}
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
                <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.65" strokeLinecap="round" strokeLinejoin="round">
                  <path d="m4 16.5-.5 4 4-.5L20 7.5l-3.5-3.5zM14.5 6l3.5 3.5" />
                </svg>
              </Action>
            )}
          </div>
        </div>
        {folderTree.length > 0 && (
          <div className="folder-tree-scroll">
            <Tree blockNode virtual={false} expandedKeys={expansion.keys}
              selectedKeys={current ? [current.id] : []}
              treeData={folderTree}
              onExpand={(keys) => setExpansion({ ...expansion, keys })}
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
          setDragCount(Math.max(1, Array.from(event.dataTransfer.items ?? []).filter((item) => item.kind === 'file').length))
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
            <FolderBreadcrumb root={{ label: t('resources.root'), to: `/resources/${projectId}` }} items={trail.map((n) => ({ id: n.id, label: n.name, to: `/resources/${projectId}/${n.id}` }))} />
          </nav>
          {loading && earlier && <span className="updating-note" role="status">{t('common.updating')}</span>}
          <Action intent="primary"
            disabled={!addReason && (summaryLoading || (!current && !needsFirstFolder && !writableFolders.length))}
            aria-disabled={addReason ? true : undefined} aria-describedby={addReason ? 'add-files-reason' : undefined}
            onClick={() => { if (!addReason) chooseUploadFolder() }}>
            <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.65" strokeLinecap="round"><path d="M5 12h14M12 5v14" /></svg>
            {t('uploads.addFiles')}
          </Action>
        </div>
        {addReason && <p id="add-files-reason" className="disabled-reason">{t(addReason)}</p>}
        {dragging && <div className="file-drop-hint" role="status">{dropHint}</div>}
        {!addReason && <InlineTip id="drop" />}
        {failure && <Alert role="alert" type="error" showIcon title={failure} />}
        {archived && <Alert type="info" showIcon title={t('resources.archivedNote')} />}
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
        <div ref={folderView} data-direction={expansion.direction} key={selectedId ?? 'summary'} role="region" aria-label={t('resources.files')} tabIndex={0}
          className="project-file-table" aria-busy={loading || inventory?.retrying || false} data-loaded={published.length > 0 || undefined}>
          {readError && published.length > 0 && (
            <Alert role="alert" type="warning" showIcon title={readError}
              action={<Action intent="utility" size="small" loading={inventory?.retrying} onClick={retryRead}>{t('common.retry')}</Action>} />
          )}
          {published.length === 0 ? (
            <div className="project-file-empty">
              {readError ? (
                <>
                  <span role="alert">{readError}</span>
                  <Action intent="utility" size="small" loading={inventory?.retrying} onClick={retryRead}>
                    {t('common.retry')}
                  </Action>
                </>
              ) : loading
                ? <span role="status">{t('common.loading')}</span>
                : <EmptyState icon="folder" title={t(selectedId ? 'resources.emptyFolder' : 'resources.emptyProjectFiles')} />}
            </div>
          ) : (
          <div ref={tableBox} style={{ position: 'relative' }}>
          {published.length > 1 && <InlineTip id="multiselect" />}
          <Table<UploadItem>
            onRow={(item) => ({ tabIndex: 0, onKeyDown: (event: React.KeyboardEvent<HTMLTableRowElement>) => {
              if (event.defaultPrevented || event.target !== event.currentTarget) return
              if (event.key === 'Escape' && chosen.length) {
                setSelection({ folder: selectedId, ids: [] })
                return
              }
              if (event.key !== ' ') return
              event.preventDefault()
              if (!event.repeat) event.currentTarget.querySelector<HTMLInputElement>('input[type="checkbox"]')?.click()
            }, onContextMenu: (event) => {
              const multi = chosen.length > 1 && chosen.some((row) => row.itemId === item.itemId)
              if (!multi) setSelection({ folder: selectedId, ids: [item.itemId] })
              contextMenu.show(event, multi ? [
                { key: 'download', icon: <MenuIcon action="download" />, label: t('resources.downloadSelected'), onClick: () => void download(chosen) },
                { key: 'move', icon: <MenuIcon action="move" />, label: t('resources.move') + '…', disabled: moveBlocked, onClick: moveChosen },
              ] : fileActions(item))
            } })}
            rowKey="itemId"
            rowSelection={{
              selectedRowKeys: chosen.map((item) => item.itemId),
              onChange: (keys) => {
                if (keys.length > 0) markTipRead('multiselect')
                setSelection({ folder: selectedId, ids: keys.map(String) })
              },
              getCheckboxProps: (item) => ({ 'aria-label': t('resources.selectFile', { name: item.rootName }) }),
            }}
            dataSource={shown}
            className="data-table"
            tableLayout="fixed"
            components={{ header: { cell: ResizableHeaderCell } }}
            rowClassName={(_, index) => (index % 2 ? 'row-alt' : '')}
            scroll={{ x: 32 + columns.total([...(selectedId ? [] : ['folder']), 'name', 'size', 'uploader', 'time', 'actions']) }}
            pagination={{ hideOnSinglePage: true, pageSize: filePageSize, current: Math.min(filePage, Math.ceil(shown.length / filePageSize) || 1), onChange: setFilePage }}
            columns={[
              {
                ...fileColumn('name', t('uploads.fileName')),
                dataIndex: 'rootName',
                rowScope: 'row',
                onCell: item => ({ 'aria-label': item.rootName }),
                render: (name, item) => (
                  <div className="file-name-cell">
                      <PreviewFileName item={item} projectId={projectId}><MiddleName name={name} /></PreviewFileName>
                      {item.state === 'ready' && (
                        <span className="pending-sync-tag">
                          <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.65" strokeLinecap="round" strokeLinejoin="round"><circle cx="12" cy="12" r="8.5" /><path d="M12 7.5V12l3 2" /></svg>
                          {t('resources.pendingSync')}
                        </span>
                      )}
                  </div>
                ),
              },
              ...(selectedId ? [] : [{
                ...fileColumn('folder', t('resources.containingFolder')),
                render: (_: unknown, item: UploadItem) => {
                  const id = item.folderId
                  const path = id && label(id)
                  return id && path ? <Link to={`/resources/${projectId}/${id}`}>{path}</Link> : '—'
                },
              }]),
              { ...fileColumn('size', t('files.size')), render: (_, item) => formatBytes(item.byteSize) },
              { ...fileColumn('uploader', t('files.uploader')), dataIndex: 'uploadedByName' },
              {
                ...fileColumn('time', t('files.time')),
                render: (_, item) =>
                  new Intl.DateTimeFormat(locale, { dateStyle: 'medium', timeStyle: 'short' }).format(
                    new Date(item.uploadedAt),
                  ),
              },
              {
                title: <span className="sr-only">{t('files.actions')}</span>,
                width: columns.width('actions'),
                render: (_, item) => (
                  <ActionMenu items={fileActions(item)}>
                    <Action intent="icon" size="small" className="file-row-actions"
                      aria-label={t('files.actions') + ': ' + item.rootName}>···</Action>
                  </ActionMenu>
                ),
              },
            ]}
          /></div>)}
        </div>
      </section>
      {contextMenu.popup}
      {chosen.length > 0 && (
        <div className="selection-bar" onKeyDown={event => {
          if (event.key === 'Escape') { event.preventDefault(); clearSelection() }
        }} role="region" aria-label={t('resources.selection')}>
          <Material surface="selection" />
          <strong role="status">{t('resources.selectedCount', { count: chosen.length })}</strong>
          <Action intent="utility" loading={downloading} onClick={() => void download(chosen)}><MenuIcon action="download" />{t('uploads.download')}</Action>
          <Action intent="utility" aria-disabled={moveBlocked || undefined}
            aria-describedby={moveBlocked ? 'selection-move-reason' : undefined}
            onClick={() => { if (!moveBlocked) moveChosen() }}><MenuIcon action="move" />{t('resources.move')}</Action>
          <Action intent="inline" onClick={clearSelection}>{t('resources.clearSelection')}</Action>
          {moveBlocked && <p id="selection-move-reason" className="disabled-reason">{t('resources.moveBlocked')}</p>}
        </div>
      )}
      <NameDialog spec={dialog} onClose={() => setDialog(null)} />
      <MoveDialog spec={moving} onClose={() => setMoving(null)} />
    </div>
  )
}
