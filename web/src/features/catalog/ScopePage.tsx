import { ViewChoice } from '../../app/Choices.tsx'
import { LoadingSkeleton } from '../../app/LoadingSkeleton.tsx'
import { useLayoutEffect, useRef, useState } from 'react'
import { Navigate, useLocation, useNavigate, useParams, useSearchParams } from 'react-router'
import { useI18n } from '../../i18n/useI18n.ts'
import { revealSection, revealTab } from '../../app/motion.ts'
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
  const experimentsPane = useRef<HTMLDivElement>(null)
  const resourcesPane = useRef<HTMLDivElement>(null)
  const [searching, setSearching] = useState(false)
  const redirecting =
    (section === 'resources' && itemId === 'records' && Boolean(query.get('record'))) ||
    (section === 'experiments' && (Boolean(itemId) || location.pathname.endsWith('/import')))
  const initialSection: ('experiments' | 'resources')[] =
    !redirecting && (section === 'resources' || section === 'experiments') ? [section] : []
  const [visited, setVisited] = useState<{ projectId: string; sections: ('experiments' | 'resources')[] }>(() => ({
    projectId: projectId ?? '',
    sections: initialSection,
  }))
  if (visited.projectId !== (projectId ?? '')) {
    setVisited({
      projectId: projectId ?? '',
      sections: initialSection,
    })
  } else if (!redirecting && (section === 'experiments' || section === 'resources') && !visited.sections.includes(section)) {
    setVisited({ projectId: visited.projectId, sections: [...visited.sections, section] })
  }
  const scrollKey = `${projectId ?? ''}:${section}`
  const lastScroll = useRef({ projectId, section })
  // FL-019 B: Preserve scroll across experiments <-> resources switches within the same project
  // so the toolbar stays anchored under the pointer; restore cached scroll across projects or search.
  useLayoutEffect(() => {
    const scroller = document.scrollingElement
    const previous = lastScroll.current
    lastScroll.current = { projectId, section }
    if (!scroller) return
    const sameProjectTabSwitch =
      previous.projectId === projectId &&
      previous.section !== section &&
      previous.section !== 'search' &&
      section !== 'search'
    if (!sameProjectTabSwitch) {
      const saved = sectionScrollCache.get(scrollKey)
      scroller.scrollTop = saved ?? 0
    }
    return () => {
      sectionScrollCache.set(scrollKey, scroller.scrollTop)
    }
  }, [projectId, section, scrollKey])
  const [resourceScope, setResourceScope] = useState<{ projectId?: string; folderId?: string; legacyOriginals: boolean }>(() => ({
    projectId,
    folderId: section === 'resources' && itemId !== 'records' ? itemId : undefined,
    legacyOriginals: section === 'resources' && itemId === 'records',
  }))
  const nextFolderId = section === 'resources' && itemId !== 'records' ? itemId : undefined
  const nextLegacyOriginals = section === 'resources' && itemId === 'records'
  if (resourceScope.projectId !== projectId) {
    setResourceScope({ projectId, folderId: nextFolderId, legacyOriginals: nextLegacyOriginals })
  } else if (section === 'resources' && (resourceScope.folderId !== nextFolderId || resourceScope.legacyOriginals !== nextLegacyOriginals)) {
    setResourceScope({ projectId, folderId: nextFolderId, legacyOriginals: nextLegacyOriginals })
  }
  const active =
    section === 'search'
      ? (location.state as { from?: string } | null)?.from?.startsWith('/resources/')
        ? 'resources'
        : 'experiments'
      : section
  const lastView = useRef({ section, projectId })
  useLayoutEffect(() => {
    const previous = lastView.current
    lastView.current = { section, projectId }
    if (previous.projectId !== projectId || previous.section === section) return
    const animation =
      section === 'resources' && previous.section === 'experiments'
        ? revealTab(resourcesPane.current, 1)
        : section === 'experiments' && previous.section === 'resources'
          ? revealTab(experimentsPane.current, -1)
          : revealSection(content.current)
    return () => animation?.cancel()
  }, [section, projectId])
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
  const views = [
    { value: 'experiments', label: t('project.registration') },
    { value: 'resources', label: t('project.files') },
  ]
  const openView = (value: string) => void navigate(`/${value}/${project.id}`)
  return (
    <section className="project-page">
      <ProjectHeading key={project.id} project={project} />
      <div className="project-toolbar">
        <ViewChoice label={t('project.workspace')} value={active} items={views} onChange={openView} />
        <ProjectSearchBar projectId={project.id} searching={section === 'search' && searching} />
      </div>
      <section ref={content} className="project-content">
      {section === 'search' && (
        <SearchPage key={'results-' + project.id} onLoadingChange={setSearching} />
      )}
      {section !== 'search' && visited.sections.includes('resources') && (
        <div ref={resourcesPane} hidden={section !== 'resources'}>
          <ResourcesPanel key={project.id}
            projectId={project.id}
            folderId={resourceScope.folderId}
            legacyOriginals={section === 'resources' && resourceScope.legacyOriginals}
            canUpload={!project.archived}
            archived={project.archived}
          />
        </div>
      )}
      {section !== 'search' && visited.sections.includes('experiments') && (
        <div ref={experimentsPane} hidden={section !== 'experiments'}>
          <ExperimentsPanel key={project.id} projectId={project.id} canRegister={!project.archived} visible={section === 'experiments'} />
        </div>
      )}
      </section>
    </section>
  )
}
