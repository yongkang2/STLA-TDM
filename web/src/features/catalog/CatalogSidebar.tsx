import { Button, Dropdown, Switch, Tag, Tree } from 'antd'
import type { DataNode } from 'antd/es/tree'
import { useEffect, useMemo, useState } from 'react'
import { useAuth } from '../account/useAuth.ts'
import { Link, matchPath, useLocation, useNavigate } from 'react-router'
import type { NodeKind, NodeView, ProjectView } from '../../api/catalog.ts'
import { useI18n } from '../../i18n/useI18n.ts'
import { useTeam } from '../team/useTeam.ts'
import { NameDialog, type NameDialogSpec } from './NameDialog.tsx'
import { useCatalog } from './useCatalog.ts'

function buildTree(nodes: NodeView[], parentId: string | null, showArchived: boolean, archivedLabel: string): DataNode[] {
  return nodes
    .filter((n) => n.parentId === parentId && (showArchived || !n.archived))
    .sort((a, b) => a.name.localeCompare(b.name))
    .map((n) => ({
      key: n.id,
      title: (
        <span className={n.archived ? 'node-archived' : undefined}>
          {n.name}
          {n.archived && <Tag style={{ marginInlineStart: 8 }}>{archivedLabel}</Tag>}
        </span>
      ),
      children: buildTree(nodes, n.id, showArchived, archivedLabel),
    }))
}

type VehicleShortcuts = { recent: string[]; favorites: string[] }

function readShortcuts(key: string): VehicleShortcuts {
  try {
    const data = JSON.parse(localStorage.getItem(key) ?? '{}') as Partial<VehicleShortcuts>
    const ids = (value: unknown) => Array.isArray(value) ? value.filter((id): id is string => typeof id === 'string') : []
    return { recent: ids(data.recent), favorites: ids(data.favorites) }
  } catch {
    return { recent: [], favorites: [] }
  }
}

// Vehicle picker, category tree (or resource folders), and the actions to create and maintain them.
export function CatalogSidebar() {
  const { t } = useI18n()
  const { state, createProject, createCategory, createFolder, change } = useCatalog()
  const { state: team } = useTeam()
  const navigate = useNavigate()
  const { pathname } = useLocation()
  const [showArchived, setShowArchived] = useState(false)
  const [groupOpen, setGroupOpen] = useState(true)
  const [dialog, setDialog] = useState<NameDialogSpec | null>(null)

  // The ledger pattern is a prefix so pages below a test, such as its Excel import, keep the vehicle and category selected.
  const ledger = matchPath({ path: '/experiments/:projectId/:itemId?/:testId?', end: false }, pathname)
  const resources = matchPath('/resources/:projectId/:itemId?', pathname)
  const section = resources ? 'resources' : 'experiments'
  const params = (ledger ?? resources)?.params
  const isAdmin = team.status === 'ready' && team.team.role === 'admin' && !team.team.offline

  const { state: auth } = useAuth()
  const key = auth.status === 'authenticated' ? `stla-tdm-vehicles:${auth.account.id}` : undefined
  const [shortcuts, setShortcuts] = useState(() => key ? readShortcuts(key) : { recent: [], favorites: [] })
  const catalog = state.status === 'ready' ? state.catalog : undefined
  const projects = useMemo(
    () => (catalog?.projects ?? []).filter((p) => showArchived || !p.archived),
    [catalog, showArchived],
  )
  const project: ProjectView | undefined = catalog?.projects.find((p) => p.id === params?.projectId)
  const currentProjectId = project?.id
  if (currentProjectId && !project?.archived && shortcuts.recent[0] !== currentProjectId) {
    setShortcuts({ ...shortcuts, recent: [currentProjectId, ...shortcuts.recent.filter((id) => id !== currentProjectId)].slice(0, 5) })
  }
  useEffect(() => {
    try {
      if (key) localStorage.setItem(key, JSON.stringify(shortcuts))
    } catch {
      // Shortcuts remain available until the page closes.
    }
  }, [key, shortcuts])
  if (!catalog) return null

  const options = (ids: string[]) => ids.flatMap((id) => {
    const target = projects.find((p) => p.id === id && !p.archived)
    return target ? [{ key: id, label: target.name, onClick: () => go(id) }] : []
  })
  const favorites = options(shortcuts.favorites)
  const recent = options(shortcuts.recent)
  const isFavorite = currentProjectId !== undefined && shortcuts.favorites.includes(currentProjectId)
  const toggleFavorite = () => {
    if (!currentProjectId) return
    setShortcuts((current) => ({
      ...current,
      favorites: isFavorite ? current.favorites.filter((id) => id !== currentProjectId) : [...current.favorites, currentProjectId],
    }))
  }
  const selected = project && params?.itemId ? (section === 'resources' ? project.folders : project.categories).find((n) => n.id === params.itemId) : undefined
  const go = (projectId: string, itemId?: string) => void navigate(`/${section}/${projectId}${itemId ? `/${itemId}` : ''}`)

  const open = (spec: NameDialogSpec) => setDialog(spec)
  const rename = (kind: NodeKind, node: { id: string; name: string; version: number }, projectId: string) =>
    open({
      title: 'catalog.renameTitle',
      okText: 'catalog.save',
      initial: node.name,
      note: 'catalog.renameNote',
      submit: (name) => change(kind, projectId, node.id, { name }, node.version),
    })
  const archive = (kind: NodeKind, node: { id: string; archived: boolean; version: number }, projectId: string) =>
    void change(kind, projectId, node.id, { archived: !node.archived }, node.version).catch(() => undefined)

  const manage = [
    project && {
      key: 'rename-project',
      label: t('catalog.renameVehicle'),
      onClick: () => rename('project', project, project.id),
    },
    project && {
      key: 'archive-project',
      label: project.archived ? t('catalog.restoreVehicle') : t('catalog.archiveVehicle'),
      onClick: () => archive('project', project, project.id),
    },
    project && selected && {
      key: 'rename-item',
      label: t('catalog.renameItem'),
      onClick: () => rename(section === 'resources' ? 'folder' : 'category', selected, project.id),
    },
    project && selected && {
      key: 'archive-item',
      label: selected.archived ? t('catalog.restoreItem') : t('catalog.archiveItem'),
      onClick: () => archive(section === 'resources' ? 'folder' : 'category', selected, project.id),
    },
  ].filter(Boolean) as { key: string; label: string; onClick: () => void }[]

  return (
    <div className="catalog-sidebar">
      {catalog.stale && <p className="field-error" role="status">{t('catalog.stale')}</p>}
      <div className="project-group">
        <div className="project-group-head">
          <button type="button" className="project-group-toggle" aria-expanded={groupOpen} aria-controls="project-list" onClick={() => setGroupOpen((open) => !open)}>
            <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8"><path d="M3.5 7.5a1.5 1.5 0 0 1 1.5-1.5h4l2 2h8a1.5 1.5 0 0 1 1.5 1.5v8a1.5 1.5 0 0 1-1.5 1.5H5a1.5 1.5 0 0 1-1.5-1.5z" /></svg>
            <span>{t('nav.projects')}</span>
            <svg className="chevron" aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8"><path d="m6 9 6 6 6-6" /></svg>
          </button>
          <button
            type="button"
            className="ghost icon"
            aria-label={t('catalog.newVehicle')}
            title={t('catalog.newVehicle')}
            onClick={() =>
              open({
                title: 'catalog.newVehicle',
                okText: 'catalog.create',
                submit: async (name) => {
                  const created = await createProject(name)
                  go(created.id)
                },
              })
            }
          >
            <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8"><path d="M12 5v14M5 12h14" /></svg>
          </button>
        </div>
        {groupOpen && (
          <div id="project-list" className="project-list" role="region" aria-label={t('nav.projectList')} tabIndex={0}>
            {projects.map((p) => (
              <Link key={p.id} to={`/${section}/${encodeURIComponent(p.id)}`} className="project-link" aria-current={p.id === project?.id ? 'page' : undefined}>
                {p.name}
                {p.archived && <Tag style={{ marginInlineStart: 8 }}>{t('catalog.archivedTag')}</Tag>}
              </Link>
            ))}
          </div>
        )}
      </div>
      <div className="catalog-actions">
        {favorites.length > 0 && (
          <Dropdown menu={{ items: favorites }} trigger={['click']}>
            <Button size="small">{t('catalog.favorites')}</Button>
          </Dropdown>
        )}
        {recent.length > 0 && (
          <Dropdown menu={{ items: recent }} trigger={['click']}>
            <Button size="small">{t('catalog.recent')}</Button>
          </Dropdown>
        )}
        {project && !project.archived && (
          <Button size="small" onClick={toggleFavorite}>
            {t(isFavorite ? 'catalog.removeFavorite' : 'catalog.addFavorite')}
          </Button>
        )}
        {isAdmin && manage.length > 0 && (
          <Dropdown menu={{ items: manage }} trigger={['click']}>
            <Button size="small">{t('catalog.manage')}</Button>
          </Dropdown>
        )}
      </div>

      {project && section === 'experiments' && (
        <>
          <Button
            size="small"
            disabled={project.archived}
            onClick={() =>
              open({
                title: 'catalog.newCategory',
                okText: 'catalog.create',
                submit: async (name) => {
                  const created = await createCategory(project.id, name)
                  go(project.id, created.id)
                },
              })
            }
          >
            {t('catalog.newCategory')}
          </Button>
          {selected && !selected.parentId && !selected.archived && !project.archived &&
            !project.tests?.some((test) => test.categoryId === selected.id) && (
              <Button size="small" onClick={() => open({
                title: 'catalog.newSubcategory',
                okText: 'catalog.create',
                submit: async (name) => {
                  const created = await createCategory(project.id, name, selected.id)
                  go(project.id, created.id)
                },
              })}>
                {t('catalog.newSubcategory')}
              </Button>
            )}
          <Tree
            blockNode
            defaultExpandAll
            key={`${project.id}-${project.categories.length}-${showArchived}`}
            treeData={buildTree(project.categories, null, showArchived, t('catalog.archivedTag'))}
            selectedKeys={selected ? [selected.id] : []}
            onSelect={(keys) => go(project.id, keys[0] as string | undefined)}
          />
        </>
      )}

      {project && section === 'resources' && (
        <>
          <Button
            size="small"
            disabled={project.archived}
            onClick={() =>
              open({
                title: 'catalog.newFolder',
                okText: 'catalog.create',
                submit: async (name) => {
                  const created = await createFolder(project.id, name)
                  go(project.id, created.id)
                },
              })
            }
          >
            {t('catalog.newFolder')}
          </Button>
          <Tree
            blockNode
            treeData={buildTree(project.folders, null, showArchived, t('catalog.archivedTag'))}
            selectedKeys={selected ? [selected.id] : []}
            onSelect={(keys) => go(project.id, keys[0] as string | undefined)}
          />
        </>
      )}

      <label className="catalog-archived">
        <Switch size="small" checked={showArchived} onChange={setShowArchived} />
        {t('catalog.showArchived')}
      </label>
      <NameDialog spec={dialog} onClose={() => setDialog(null)} />
    </div>
  )
}
