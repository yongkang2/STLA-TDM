import { Empty, Spin } from 'antd'
import { useEffect, useRef } from 'react'
import { Navigate, useParams } from 'react-router'
import type { NodeView } from '../../api/catalog.ts'
import { useI18n } from '../../i18n/useI18n.ts'
import { StatusScreen } from '../account/StatusScreen.tsx'
import { ExperimentsPanel } from '../experiments/ExperimentsPanel.tsx'
import { ResourcesPanel } from '../resources/ResourcesPanel.tsx'
import { useCatalog } from './useCatalog.ts'

// The page for a chosen vehicle and category (or resource folder): the ledger of tests, or the files of the folder.
export function ScopePage({ section }: { section: 'experiments' | 'resources' }) {
  const { t } = useI18n()
  const { state, retry } = useCatalog()
  const { projectId, itemId } = useParams()
  const heading = useRef<HTMLHeadingElement>(null)
  const firstRender = useRef(true)

  // Move focus to the heading after navigation, but not on first load.
  useEffect(() => {
    if (firstRender.current) {
      firstRender.current = false
      return
    }
    heading.current?.focus()
  }, [section, projectId, itemId])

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
  const trail: string[] = [project.name]
  for (let node = item; node; node = nodes.find((n) => n.id === node?.parentId)) trail.splice(1, 0, node.name)
  const crumbs = [t(section === 'experiments' ? 'nav.ledger' : 'nav.resources'), ...trail.slice(0, -1)]

  return (
    <section>
      <p className="path">{crumbs.join(' › ')}</p>
      <h1 ref={heading} tabIndex={-1}>
        {trail.at(-1)}
      </h1>
      {section === 'experiments' && item ? (
        <ExperimentsPanel key={`${project.id}/${item.id}`} projectId={project.id} categoryId={item.id} canRegister={!project.archived && !item.archived} />
      ) : section === 'resources' ? (
        <ResourcesPanel projectId={project.id} folderId={item?.id} canUpload={!project.archived && !item?.archived} archived={Boolean(item?.archived)} />
      ) : (
        <Empty description={t('ledger.chooseCategory')} />
      )}
    </section>
  )
}
