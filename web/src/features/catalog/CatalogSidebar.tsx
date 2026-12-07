import { Tag } from 'antd'
import gsap from 'gsap'
import { useId, useLayoutEffect, useRef, useState } from 'react'
import { Link, useNavigate } from 'react-router'
import { reducedMotion } from '../../app/motion.ts'
import { useI18n } from '../../i18n/useI18n.ts'
import { NameDialog, type NameDialogSpec } from './NameDialog.tsx'
import { projectCreateDialog } from './projectDialog.ts'
import { useCatalog } from './useCatalog.ts'

function readOrder(key: string): string[] {
  try {
    const value: unknown = JSON.parse(localStorage.getItem(key) ?? '[]')
    return Array.isArray(value) && value.every((id) => typeof id === 'string') ? value : []
  } catch {
    return []
  }
}

export function CatalogSidebar({ accountId, currentProject, rail, onNavigate }: {
  accountId: string
  currentProject: string | undefined
  rail: boolean
  onNavigate: () => void
}) {
  const { t } = useI18n()
  const { state, createProject } = useCatalog()
  const navigate = useNavigate()
  const storageKey = 'stla-tdm.sidebar-order.' + accountId
  const [order, setOrder] = useState(() => readOrder(storageKey))
  const [groupOpen, setGroupOpen] = useState(true)
  const [dialog, setDialog] = useState<NameDialogSpec | null>(null)
  const [dropTarget, setDropTarget] = useState<string>()
  const [announcement, setAnnouncement] = useState<{ name: string; position: number; total: number }>()
  const listId = useId()
  const list = useRef<HTMLDivElement>(null)
  const dragProject = useRef<string>(null)
  const previousTop = useRef<Map<string, number>>(null)
  const movedControl = useRef<HTMLButtonElement | null>(null)

  useLayoutEffect(() => {
    if (movedControl.current) {
      movedControl.current.focus({ preventScroll: true })
      movedControl.current.scrollIntoView?.({ block: 'nearest' })
    }
    movedControl.current = null
    const before = previousTop.current
    previousTop.current = null
    if (!before || reducedMotion()) return
    for (const row of list.current?.querySelectorAll<HTMLElement>('[data-project-id]') ?? []) {
      const top = before.get(row.dataset.projectId!)
      if (top === undefined) continue
      const offset = top - row.getBoundingClientRect().top
      if (offset) gsap.fromTo(row, { y: offset }, { y: 0, duration: 0.15, ease: 'ease-out', clearProps: 'transform' })
    }
  }, [order])

  if (state.status !== 'ready') return null
  const ranks = new Map(order.map((id, index) => [id, index]))
  const rank = (id: string) => ranks.get(id) ?? order.length
  const projects = [...state.catalog.projects].sort((a, b) => rank(a.id) - rank(b.id))
  const move = (id: string, destination: number) => {
    const from = projects.findIndex((project) => project.id === id)
    if (from === -1 || from === destination || destination < 0 || destination >= projects.length) return
    if (!reducedMotion()) {
      const positions = new Map<string, number>()
      for (const row of list.current?.querySelectorAll<HTMLElement>('[data-project-id]') ?? []) {
        positions.set(row.dataset.projectId!, row.getBoundingClientRect().top)
        gsap.killTweensOf(row)
        gsap.set(row, { clearProps: 'transform' })
      }
      previousTop.current = positions
    }
    const next = projects.map((project) => project.id)
    next.splice(from, 1)
    next.splice(destination, 0, id)
    const nextOrder = [...order.filter((old) => !next.includes(old)), ...next]
    setOrder(nextOrder)
    setAnnouncement({ name: projects[from]!.name, position: destination + 1, total: projects.length })
    try {
      localStorage.setItem(storageKey, JSON.stringify(nextOrder))
    } catch {
      // The current session still keeps the order when browser storage is unavailable.
    }
  }

  const closeFlyout = () => {
    if (rail && list.current?.matches(':popover-open')) list.current.hidePopover()
  }
  const startProject = () => {
    closeFlyout()
    setDialog(projectCreateDialog(createProject, (project) => {
      void navigate('/experiments/' + project.id)
      onNavigate()
    }))
  }

  const newButton = (
    <button type="button" className="glass-button project-add" aria-label={t('catalog.newVehicle')} onClick={startProject}>+</button>
  )

  return (
    <div className="catalog-sidebar">
      <div className="project-group">
        <div className="project-group-head">
          <button
            type="button"
            className="project-group-toggle"
            aria-label={t('nav.projects')}
            aria-expanded={rail ? undefined : groupOpen}
            aria-controls={listId}
            popoverTarget={rail ? listId : undefined}
            data-nav-active={(rail || !groupOpen) && projects.some((project) => project.id === currentProject) || undefined}
            onClick={(event) => {
              if (rail) list.current?.style.setProperty('--flyout-top', event.currentTarget.getBoundingClientRect().top + 'px')
              else setGroupOpen((open) => !open)
            }}
          >
            <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8">
              <path d="M3 7h6l2 2h10v11H3z" />
            </svg>
            <span className="navigation-label">{t('nav.projects')}</span>
            <svg aria-hidden="true" className="project-chevron navigation-label" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8">
              <path d="m9 6 6 6-6 6" />
            </svg>
          </button>
          {!rail && newButton}
        </div>
        <div className="project-accordion" data-closed={!rail && !groupOpen || undefined}>
        <div ref={list} id={listId} className={rail ? 'project-list project-flyout glass-surface' : 'project-list'}
          popover={rail ? 'auto' : undefined} inert={!rail && !groupOpen}
          aria-hidden={!rail && !groupOpen || undefined}
          role="region" aria-label={t('nav.projectList')} tabIndex={0}>
          {rail && <div className="project-flyout-heading"><strong>{t('nav.projects')}</strong>{newButton}</div>}
          {projects.map((project, index) => (
            <div key={project.id} className="project-navigation-row" data-project-id={project.id}
              data-drop-target={dropTarget === project.id || undefined}
              onDragOver={(event) => {
                if (!dragProject.current || dragProject.current === project.id) return
                event.preventDefault()
                event.dataTransfer.dropEffect = 'move'
                setDropTarget(project.id)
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
              <Link to={'/experiments/' + encodeURIComponent(project.id)} className="project-link"
                aria-current={project.id === currentProject ? 'page' : undefined}
                onClick={() => { closeFlyout(); onNavigate() }}>
                <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.65"><path d="M3 7V5h6l2 3h10v11H3z" /></svg>
                <span>{project.name}</span>
                {project.archived && <Tag>{t('catalog.archivedTag')}</Tag>}
              </Link>
              {projects.length > 1 && (
                <button type="button" className="glass-button project-grip" draggable
                  title={t('nav.moveProject', { name: project.name })}
                  aria-label={t('nav.moveProject', { name: project.name })}
                  aria-keyshortcuts="ArrowUp ArrowDown"
                  onDragStart={(event) => {
                    dragProject.current = project.id
                    event.dataTransfer.setData('text/plain', project.id)
                    event.dataTransfer.effectAllowed = 'move'
                  }}
                  onDragEnd={() => { dragProject.current = null; setDropTarget(undefined) }}
                  onKeyDown={(event) => {
                    if (event.key !== 'ArrowUp' && event.key !== 'ArrowDown') return
                    event.preventDefault()
                    const target = index + (event.key === 'ArrowUp' ? -1 : 1)
                    if (target < 0 || target >= projects.length) return
                    movedControl.current = event.currentTarget
                    move(project.id, target)
                  }}>
                  <svg aria-hidden="true" viewBox="0 0 16 16" fill="currentColor">
                    <circle cx="6" cy="4" r="1" /><circle cx="10" cy="4" r="1" />
                    <circle cx="6" cy="8" r="1" /><circle cx="10" cy="8" r="1" />
                    <circle cx="6" cy="12" r="1" /><circle cx="10" cy="12" r="1" />
                  </svg>
                </button>
              )}
            </div>
          ))}
        </div>
        </div>
        <span className="sr-only" role="status">{announcement && t('nav.projectMoved', announcement)}</span>
      </div>
      <NameDialog spec={dialog} onClose={() => setDialog(null)} />
    </div>
  )
}
