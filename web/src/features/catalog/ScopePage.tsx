import { Empty, Spin } from 'antd'
import { useEffect, useRef } from 'react'
import { Link, Navigate, useNavigate, useParams, useSearchParams } from 'react-router'
import { categoryTrail, testPath, type NodeView } from '../../api/catalog.ts'
import { useI18n } from '../../i18n/useI18n.ts'
import { StatusScreen } from '../account/StatusScreen.tsx'
import { ExperimentsPanel } from '../experiments/ExperimentsPanel.tsx'
import { ImportWizard } from '../experiments/import/ImportWizard.tsx'
import { ResourcesPanel } from '../resources/ResourcesPanel.tsx'
import { useCatalog } from './useCatalog.ts'
import { LegacyRecordLink, ProjectTests } from './ProjectTests.tsx'

// The page for a chosen vehicle and category (or resource folder): the ledger of tests, or the files of the folder.
// With `importing`, the same scope hosts the Excel import of one test as its own page.
export function ScopePage({ section, importing = false }: { section: 'experiments' | 'resources'; importing?: boolean }) {
  const { t } = useI18n()
  const navigate = useNavigate()
  const { state, retry } = useCatalog()
  const { projectId, itemId, testId } = useParams()
  const [query] = useSearchParams()
  const heading = useRef<HTMLHeadingElement>(null)
  const firstRender = useRef(true)

  // Move focus to the heading after navigation, but not on first load.
  useEffect(() => {
    if (firstRender.current) {
      firstRender.current = false
      return
    }
    heading.current?.focus()
  }, [section, projectId, itemId, testId, importing])

  if (state.status === 'error') return <StatusScreen state={state} retry={retry} />
  if (state.status === 'loading') {
    return (
      <div className="screen-center">
        <Spin aria-label={t('common.loading')} />
      </div>
    )
  }

  const { projects } = state.catalog
  if (!projectId) {
    const first = projects.find((p) => !p.archived)
    if (first) return <Navigate to={`/${section}/${first.id}`} replace />
    return (
      <section>
        <h1 ref={heading} tabIndex={-1}>
          {t(section === 'experiments' ? 'nav.ledger' : 'nav.resources')}
        </h1>
        <Empty description={t('catalog.emptyProjects')} />
      </section>
    )
  }

  const project = projects.find((p) => p.id === projectId)
  if (!project) return <Navigate to={`/${section}`} replace />

  const nodes: NodeView[] = section === 'experiments' ? project.categories : project.folders
  const item = nodes.find((n) => n.id === itemId)
  const test = project.tests?.find((candidate) => candidate.id === testId && candidate.categoryId === item?.id)
  const recordId = query.get('test')
  if (section === 'experiments' && recordId && itemId && !testId)
    return <LegacyRecordLink key={`${project.id}/${recordId}`} projectId={project.id} recordId={recordId} />
  if (section === 'experiments' && testId && !test)
    return <Empty description={t('error.not-found')} />

  const trail: string[] = [project.name]
  for (let node = item; node; node = nodes.find((n) => n.id === node?.parentId)) trail.splice(1, 0, node.name)
  if (test) trail.push(test.name)
  const crumbs = [t(section === 'experiments' ? 'nav.ledger' : 'nav.resources'), ...trail.slice(0, -1)]
  const canRegister = Boolean(item && !project.archived &&
    !categoryTrail(project.categories, item.id).some((node) => node.archived) &&
    !project.categories.some((node) => node.parentId === item.id))

  if (importing && !itemId) {
    if (project.archived) return <Navigate to={testPath(project.id)} replace />
    return (
      <section className="scope">
        <p className="path">
          {t('nav.ledger')} — <Link to={testPath(project.id)}>{project.name}</Link>
        </p>
        <h1 ref={heading} tabIndex={-1}>{t('import.title')}</h1>
        <div className="scope-body">
          <ImportWizard projectId={project.id} projectName={project.name} onDone={() => void navigate(testPath(project.id))} />
        </div>
      </section>
    )
  }

  if (importing) {
    if (!test || !item || !canRegister || test.pendingOnly) return <Navigate to={testPath(project.id, item?.id, test?.id)} replace />
    const back = testPath(project.id, item.id, test.id)
    return (
      <section className="scope">
        <p className="path">
          {crumbs[0]} › <Link to={testPath(project.id)}>{project.name}</Link>
          {crumbs.slice(2).map((crumb) => ` › ${crumb}`)} › <Link to={back}>{test.name}</Link>
        </p>
        <h1 ref={heading} tabIndex={-1}>{t('import.title')}</h1>
        <div className="scope-body">
          <ImportWizard projectId={project.id} projectName={project.name} categoryId={item.id} test={test} onDone={() => void navigate(back)} />
        </div>
      </section>
    )
  }

  return (
    <section className="scope">
      <p className="path">
        {section === 'experiments' && item ? (
          <>{crumbs[0]} › <Link to={testPath(project.id)}>{project.name}</Link>
            {crumbs.slice(2).map((crumb) => ` › ${crumb}`)}
          </>
        ) : crumbs.join(' › ')}
      </p>
      <h1 ref={heading} tabIndex={-1}>
        {trail.at(-1)}
      </h1>
      <nav className="project-navigation" aria-label={t('project.workspace')}>
        <Link to={testPath(project.id)} aria-current={section === 'experiments' ? 'page' : undefined}>
          {t('project.registration')}
        </Link>
        <Link to={`/resources/${project.id}`} aria-current={section === 'resources' ? 'page' : undefined}>
          {t('project.files')}
        </Link>
      </nav>
      <div className="scope-body">
        {section === 'resources' ? (
          <ResourcesPanel projectId={project.id} folderId={item?.id} records={itemId === 'records' ? { recordId: query.get('record') ?? undefined } : undefined} canUpload={!project.archived && !item?.archived} archived={Boolean(item?.archived)} />
        ) : !itemId ? (
          <ExperimentsPanel key={project.id} projectId={project.id} canRegister={!project.archived} />
        ) : test ? (
          <ExperimentsPanel key={test.id} projectId={project.id} test={test} canRegister={canRegister && !test.pendingOnly} />
        ) : (
          <ProjectTests key={project.id} project={project} category={item} stale={state.catalog.stale} />
        )}
      </div>
    </section>
  )
}
