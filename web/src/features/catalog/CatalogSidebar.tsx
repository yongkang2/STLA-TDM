import { WidgetButton } from '../../app/Action.tsx'
import { Tag, Tooltip } from 'antd'
import { MenuIcon } from '../../app/ContextMenu.tsx'
import { useContextMenu } from '../../app/useContextMenu.tsx'
import { useTeam } from '../team/useTeam.ts'
import { RecycleDialog } from './RecycleDialog.tsx'
import type { RecycleTarget } from '../../api/recycle.ts'
import { projectCreateDialog, projectEditDialog } from './projectDialog.ts'
import { useId, useLayoutEffect, useRef, useState } from 'react'
import { Link, useLocation, useNavigate, type LinkProps } from 'react-router'
import type { ProjectView } from '../../api/catalog.ts'
import { InlineTip } from '../../app/InlineTip.tsx'
import { reducedMotion } from '../../app/motion.ts'
import { markTipRead, useLastViews, useProjectFavorites, useReadTips } from '../../app/preferences.ts'
import { useI18n } from '../../i18n/useI18n.ts'
import { NameDialog, type NameDialogSpec } from './NameDialog.tsx'
import { ProjectIcon } from './ProjectIcon.tsx'
import { useCatalog } from './useCatalog.ts'

function readOrder(key: string): string[] {
  try {
    const value: unknown = JSON.parse(localStorage.getItem(key) ?? '[]')
    return Array.isArray(value) && value.every((id) => typeof id === 'string') ? value : []
  } catch {
    return []
  }
}

function ProjectLink({ project, current, onNavigate, ...interaction }: {
  project: ProjectView
  current: boolean
  onNavigate: () => void
} & Pick<LinkProps, 'draggable' | 'onDragStart' | 'onDragEnd' | 'onKeyDown' | 'aria-keyshortcuts'>) {
  const { t } = useI18n()
  const name = useRef<HTMLSpanElement>(null)
  const [truncated, setTruncated] = useState(false)
  const lastView = useLastViews()[project.id] ?? 'experiments'

  // UX-001: Check truncation lazily on hover/focus instead of running a ResizeObserver per project row during sidebar collapse.
  const checkTruncation = () => {
    const label = name.current
    if (label) setTruncated(label.scrollWidth > label.clientWidth + 1)
  }

  return (
    <Tooltip title={truncated ? project.name : undefined} trigger={['hover', 'focus']} placement="topLeft" mouseEnterDelay={0.35}
      getPopupContainer={(trigger) => trigger.closest<HTMLElement>('.project-flyout') ?? document.body}
      styles={{ root: { maxWidth: 'min(250px, calc(100vw - 3rem))' }, container: { overflowWrap: 'anywhere' } }}>
      <Link {...interaction} to={`/${lastView}/` + encodeURIComponent(project.id)} className="project-link"
        aria-current={current ? 'page' : undefined} onClick={onNavigate}
        onPointerEnter={checkTruncation} onFocus={checkTruncation}>
        <ProjectIcon icon={project.icon} />
        <span className="project-name" ref={name}>{project.name}</span>
        {project.archived && <Tag>{t('catalog.archivedTag')}</Tag>}
      </Link>
    </Tooltip>
  )
}

export function CatalogSidebar({ accountId, currentProject, rail, onNavigate }: {
  accountId: string
  currentProject: string | undefined
  rail: boolean
  onNavigate: () => void
}) {
  const { t } = useI18n()
  const { state, createProject, change, refresh } = useCatalog()
  const { state: team } = useTeam()
  const memberId = team.status === 'ready' ? team.team.memberId : null
  const { favorites, toggle } = useProjectFavorites(accountId, memberId)
  const [favoritesOpen, setFavoritesOpen] = useState(true)
  const favoritesId = useId()
  const canManage = team.status === 'ready' && team.team.role === 'admin' && !team.team.offline
  const contextMenu = useContextMenu()
  const navigate = useNavigate()
  const readTips = useReadTips()
  const [recycle, setRecycle] = useState<RecycleTarget>()
  const storageKey = 'stla-tdm.sidebar-order.' + accountId
  const [order, setOrder] = useState(() => readOrder(storageKey))
  const [groupOpen, setGroupOpen] = useState(true)
  const location = useLocation()
  const [groupFocus, setGroupFocus] = useState<string>()
  const focused = groupFocus === location.key
  const [flyoutOpen, setFlyoutOpen] = useState(false)
  const [dialog, setDialog] = useState<NameDialogSpec | null>(null)
  const [dropTarget, setDropTarget] = useState<{ id: string; side: 'before' | 'after' }>()
  const [announcement, setAnnouncement] = useState<{ name: string; position: number; total: number }>()
  const listId = useId()
  const flyoutId = useId()
  const list = useRef<HTMLDivElement>(null)
  const flyout = useRef<HTMLDivElement>(null)
  const visibleList = rail ? flyout : list
  const listOpen = rail ? flyoutOpen : groupOpen
  useLayoutEffect(() => {
    const container = visibleList.current
    if (!container || !listOpen || !currentProject || state.status !== 'ready') return
    const reveal = () => {
      const link = container.querySelector<HTMLElement>('[aria-current="page"]')
      if (!link || !container.clientHeight) return
      const item = link.getBoundingClientRect()
      const bounds = container.getBoundingClientRect()
      const inset = Math.max(0, (container.clientHeight - item.height) / 2)
      if (item.top < bounds.top || item.bottom > bounds.bottom) {
        // Center deep links, letting the browser clamp at the first and last rows.
        container.scrollTop += item.top - bounds.top - inset
      }
    }
    reveal()
    const accordion = container.closest('.project-accordion')
    const settled = (event: Event) => { if (event.target === accordion) reveal() }
    accordion?.addEventListener('transitionend', settled)
    return () => accordion?.removeEventListener('transitionend', settled)
  }, [currentProject, visibleList, listOpen, state.status])
  const dragProject = useRef<string>(null)
  const previousTop = useRef<Map<string, number>>(null)
  const movedControl = useRef<HTMLAnchorElement | null>(null)

  useLayoutEffect(() => {
    if (movedControl.current) {
      movedControl.current.focus({ preventScroll: true })
      movedControl.current.scrollIntoView?.({ block: 'nearest' })
    }
    movedControl.current = null
    const before = previousTop.current
    previousTop.current = null
    if (!before || reducedMotion()) return
    for (const row of visibleList.current?.querySelectorAll<HTMLElement>('[data-project-id]') ?? []) {
      const top = before.get(row.dataset.projectId!)
      if (top === undefined) continue
      const offset = top - row.getBoundingClientRect().top
      if (offset && row.animate) {
        row.animate([{ transform: `translate3d(0, ${offset}px, 0)` }, { transform: 'none' }], {
          duration: 180,
          easing: 'cubic-bezier(0.22, 1, 0.36, 1)',
        })
      }
    }
  }, [order, visibleList])

  if (state.status !== 'ready') return null
  const ranks = new Map(order.map((id, index) => [id, index]))
  const rank = (id: string) => ranks.get(id) ?? order.length
  const projects = [...state.catalog.projects].sort((a, b) => rank(a.id) - rank(b.id))
  const favoriteProjects = projects.filter(project => favorites.includes(project.id))
  const move = (id: string, destination: number) => {
    const from = projects.findIndex((project) => project.id === id)
    if (from === -1 || from === destination || destination < 0 || destination >= projects.length) return
    if (!reducedMotion()) {
      const positions = new Map<string, number>()
      for (const row of visibleList.current?.querySelectorAll<HTMLElement>('[data-project-id]') ?? []) {
        positions.set(row.dataset.projectId!, row.getBoundingClientRect().top)
        row.getAnimations?.().forEach((a) => a.cancel())
      }
      previousTop.current = positions
    }
    const next = projects.map((project) => project.id)
    next.splice(from, 1)
    next.splice(destination, 0, id)
    const nextOrder = [...order.filter((old) => !next.includes(old)), ...next]
    setOrder(nextOrder)
    setAnnouncement({ name: projects[from]!.name, position: destination + 1, total: projects.length })
    markTipRead('reorder')
    try {
      localStorage.setItem(storageKey, JSON.stringify(nextOrder))
    } catch {
      // The current session still keeps the order when browser storage is unavailable.
    }
  }

  const closeFlyout = () => {
    if (flyout.current?.matches(':popover-open')) flyout.current.hidePopover()
  }
  const createAction = {
    key: 'create', icon: <MenuIcon action="folder" />, label: t('catalog.newVehicle'),
    onClick: () => {
      closeFlyout()
      markTipRead('createProject')
      setDialog(projectCreateDialog(createProject, project => {
        setGroupOpen(true)
        void navigate('/experiments/' + project.id)
        onNavigate()
      }))
    },
  }
  const projectActions = (project: ProjectView) => [
    createAction,
    ...(!project.archived && canManage ? [{ key: 'edit', icon: <MenuIcon action="edit" />, label: t('project.edit') + '…', onClick: () => setDialog(projectEditDialog(project, change)) }] : []),
    ...(canManage ? [{ key: 'recycle', icon: <MenuIcon action="delete" />, danger: true, label: t('recycle.move') + '…', onClick: () => setRecycle({ projectId: project.id, name: project.name, version: project.version }) }] : []),
    ...(memberId ? [{ key: 'favorite', icon: <MenuIcon action="favorite" />, label: t(favorites.includes(project.id) ? 'nav.removeFavorite' : 'nav.addFavorite'), onClick: () => toggle(project.id) }] : []),
  ]
  const showProjectMenu = (event: React.MouseEvent<HTMLElement>, project: ProjectView) => {
    markTipRead('projectMenu')
    contextMenu.show(event, projectActions(project))
  }
  const rows = projects.map((project, index) => (
    <div key={project.id} className="project-navigation-row" data-project-id={project.id}
      tabIndex={-1} onContextMenu={(event) => { if (canManage || memberId) showProjectMenu(event, project) }}
      data-drop-target={dropTarget?.id === project.id ? dropTarget.side : undefined}
      onDragOver={(event) => {
        if (!dragProject.current || dragProject.current === project.id) return
        event.preventDefault()
        event.dataTransfer.dropEffect = 'move'
        const from = projects.findIndex((candidate) => candidate.id === dragProject.current)
        setDropTarget({ id: project.id, side: from < index ? 'after' : 'before' })
      }}
      onDragLeave={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setDropTarget(undefined)
      }}
      onDrop={(event) => {
        if (!dragProject.current) return
        event.preventDefault()
        move(dragProject.current, index)
        dragProject.current = null
        setDropTarget(undefined)
      }}
    >
      <ProjectLink project={project} current={project.id === currentProject} draggable={projects.length > 1}
        onNavigate={() => { setGroupFocus(undefined); setGroupOpen(true); closeFlyout(); onNavigate() }}
        aria-keyshortcuts={projects.length > 1 ? 'Alt+ArrowUp Alt+ArrowDown' : undefined}
        onDragStart={(event) => {
          dragProject.current = project.id
          const row = event.currentTarget.closest('.project-navigation-row')
          row?.setAttribute('data-lifted', '')
          requestAnimationFrame(() => row?.setAttribute('data-dragging', ''))
          event.dataTransfer.setData('text/plain', project.id)
          event.dataTransfer.effectAllowed = 'move'
        }}
        onDragEnd={() => { dragProject.current = null; setDropTarget(undefined); document.querySelectorAll('.project-navigation-row[data-lifted]').forEach((row) => { row.removeAttribute('data-lifted'); row.removeAttribute('data-dragging') }) }}
        onKeyDown={(event) => {
          if (!event.altKey || event.ctrlKey || event.metaKey || event.shiftKey ||
            (event.key !== 'ArrowUp' && event.key !== 'ArrowDown')) return
          event.preventDefault()
          const target = index + (event.key === 'ArrowUp' ? -1 : 1)
          if (target < 0 || target >= projects.length) return
          movedControl.current = event.currentTarget
          move(project.id, target)
        }} />
    </div>
  ))
  const favoriteRows = favoriteProjects.map(project => (
    <div className="project-navigation-row" key={project.id} onContextMenu={event => showProjectMenu(event, project)}>
      <ProjectLink project={project} current={project.id === currentProject} onNavigate={() => { setGroupFocus(undefined); setGroupOpen(true); closeFlyout(); onNavigate() }} />
    </div>
  ))
  const tip = !readTips.includes('createProject') ? 'createProject'
    : projects.length && !readTips.includes('projectMenu') ? 'projectMenu'
    : projects.length > 1 ? 'reorder' : undefined
  const favoritesGroup = favoriteRows.length > 0 && (
    <div className="project-group">
      <div className="project-group-head">
        <WidgetButton part="disclosure" className="project-group-toggle" aria-expanded={favoritesOpen}
          aria-controls={favoritesId} onClick={() => setFavoritesOpen(open => !open)}>
          <MenuIcon action="favorite" />
          <span className="navigation-label project-group-label">{t('nav.favorites')}</span>
        </WidgetButton>
      </div>
      <div className="project-accordion" data-closed={!favoritesOpen || undefined}>
        <div id={favoritesId} className="project-list" inert={!favoritesOpen} aria-hidden={!favoritesOpen || undefined}>
          {favoriteRows}
        </div>
      </div>
    </div>
  )

  return (
    <div className="catalog-sidebar">
      {contextMenu.popup}
      {recycle && <RecycleDialog target={recycle} onClose={() => setRecycle(undefined)} onChanged={() => { void refresh() }} />}
      {!rail && favoritesGroup}
      <div className="project-group">
        <div className="project-group-head"
          data-nav-active={focused || projects.some(project => project.id === currentProject) || undefined}
          data-has-current={projects.some(project => project.id === currentProject) || undefined}>
          <WidgetButton part="disclosure"
            className="project-group-toggle"
            aria-label={t('nav.projects')}
            aria-expanded={rail ? undefined : groupOpen}
            aria-controls={rail ? flyoutId : listId}
            popoverTarget={rail ? flyoutId : undefined}
            onContextMenu={event => contextMenu.show(event, [createAction])}
            onClick={(event) => {
              setGroupFocus(location.key)
              if (rail) flyout.current?.style.setProperty('--flyout-top', event.currentTarget.getBoundingClientRect().top + 'px')
              else {
                const arrow = (event.target as Element).closest('.project-chevron')
                setGroupOpen(!groupOpen || (!arrow && !focused && !currentProject))
              }
            }}
          >
            <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.65">
              <path strokeLinejoin="round" d="M3 8V6a2 2 0 0 1 2-2h5l2 2h7a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2zM3 10h18" />
            </svg>
            <span className="navigation-label project-group-label">
              {t('nav.projects')}
              <svg aria-hidden="true" className="project-chevron" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.65">
                <path d="m9 6 6 6-6 6" />
              </svg>
            </span>
          </WidgetButton>
        </div>
        <div className="project-accordion" data-closed={rail || !groupOpen || undefined}>
          <div ref={list} id={listId} className="project-list" inert={rail || !groupOpen}
            aria-hidden={rail || !groupOpen || undefined} role="region" aria-label={t('nav.projectList')} tabIndex={0}>
            {rows}
          </div>
        </div>
        {!rail && groupOpen && tip && <InlineTip id={tip} />}
        {rail && (
          <div ref={flyout} id={flyoutId} className="project-list project-flyout glass-surface"
            popover="auto" onToggle={(event) => setFlyoutOpen(event.newState === 'open')}
            role="region" aria-label={t('nav.projectList')} tabIndex={0}>
            <div className="project-flyout-heading"><strong>{t('nav.projects')}</strong></div>
            {flyoutOpen && favoriteRows.length > 0 && (
              <section aria-label={t('nav.favorites')}>
                <div className="project-flyout-heading"><strong>{t('nav.favorites')}</strong></div>
                <div className="project-flyout-rows">{favoriteRows}</div>
              </section>
            )}
            <div className="project-flyout-rows">{flyoutOpen && rows}</div>
          </div>
        )}
        <span className="sr-only" role="status">{announcement && t('nav.projectMoved', announcement)}</span>
      </div>
      <NameDialog spec={dialog} onClose={() => setDialog(null)} />
    </div>
  )
}
