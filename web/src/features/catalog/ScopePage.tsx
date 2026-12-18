import { Segmented } from 'antd'
import { LoadingSkeleton } from '../../app/LoadingSkeleton.tsx'
import { useLayoutEffect, useRef, useState } from 'react'
import { Navigate, useLocation, useNavigate, useParams, useSearchParams } from 'react-router'
import { useI18n } from '../../i18n/useI18n.ts'
import { revealSection } from '../../app/motion.ts'
import { rememberView } from '../../app/preferences.ts'
import { StatusScreen } from '../account/StatusScreen.tsx'
import { ExperimentsPanel } from '../experiments/ExperimentsPanel.tsx'
import { ResourcesPanel } from '../resources/ResourcesPanel.tsx'
import { ProjectSearchBar } from '../search/ProjectSearchBar.tsx'
import { SearchPage } from '../search/SearchPage.tsx'
import { ProjectHeading } from './ProjectHeading.tsx'
import { useCatalog } from './useCatalog.ts'

const sectionScrollCache = new Map<string, number>()

export function ScopePage({ section }: { section: 'experiments' | 'resources' | 'search' }) {
  const { t } = useI18n()
  const { state, retry } = useCatalog()
  const { projectId, itemId } = useParams()
  const [query] = useSearchParams()
  const navigate = useNavigate()
  const location = useLocation()
  const content = useRef<HTMLElement>(null)
  const [searching, setSearching] = useState(false)
  const scrollKey = `${projectId ?? ''}:${section}`
  // FL-019 B: Preserve and restore scroll position per project & section before paint.
  useLayoutEffect(() => {
    const scroller = document.scrollingElement
    if (!scroller) return
    const saved = sectionScrollCache.get(scrollKey)
    scroller.scrollTop = saved ?? 0
    return () => {
      sectionScrollCache.set(scrollKey, scroller.scrollTop)
    }
  }, [scrollKey])
  const active =
    section === 'search'
      ? (location.state as { from?: string } | null)?.from?.startsWith('/resources/')
        ? 'resources'
        : 'experiments'
      : section
  const lastView = useRef({ active, projectId })
  useLayoutEffect(() => {
    const previous = lastView.current
    lastView.current = { active, projectId }
    const animation = previous.projectId === projectId && previous.active !== active ? revealSection(content.current) : undefined
    return () => animation?.cancel()
  }, [active, projectId])
  useLayoutEffect(() => {
    if (projectId && section !== 'search') rememberView(projectId, section)
  }, [projectId, section])
  if (state.status === 'error') return <StatusScreen state={state} retry={retry} />
  if (state.status === 'loading') return <LoadingSkeleton />
  const project = state.catalog.projects.find((p) => p.id === projectId)
  if (!projectId && state.catalog.projects[0])
    return <Navigate to={`/${section}/${state.catalog.projects[0].id}`} replace />
  if (!projectId || !project) return <Navigate to="/overview" replace />
  if (section === 'experiments' && (itemId || location.pathname.endsWith('/import')))
    return (
      <Navigate
        to={`/experiments/${projectId}${query.get('test') ? `?test=${encodeURIComponent(query.get('test')!)}` : ''}`}
        replace
      />
    )
  if (section === 'resources' && itemId === 'records' && query.get('record'))
    return <Navigate to={`/experiments/${projectId}?test=${encodeURIComponent(query.get('record')!)}`} replace />
  return (
    <section className="project-page">
      <ProjectHeading project={project} />
      <div className="project-toolbar">
        <Segmented
          className="project-segments"
          data-files={active === 'resources' || undefined}
          aria-label={t('project.workspace')}
          value={active}
          options={[
            { value: 'experiments', label: t('project.registration') },
            { value: 'resources', label: t('project.files') },
          ]}
          onChange={(value) => void navigate(`/${value}/${project.id}`)}
        />
      <ProjectSearchBar projectId={project.id} searching={section === 'search' && searching} />
      </div>
      <section ref={content} className="project-content">
      {section === 'search' ? (
        <SearchPage key={'results-' + project.id} onLoadingChange={setSearching} />
      ) : section === 'resources' ? (
        <ResourcesPanel
          projectId={project.id}
          folderId={itemId === 'records' ? undefined : itemId}
          legacyOriginals={itemId === 'records'}
          canUpload={!project.archived}
          archived={project.archived}
        />
      ) : (
        <ExperimentsPanel projectId={project.id} canRegister={!project.archived} />
      )}
      </section>
    </section>
  )
}
