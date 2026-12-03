import { Tag } from 'antd'
import { useState } from 'react'
import { Link, useLocation, useNavigate } from 'react-router'
import { useI18n } from '../../i18n/useI18n.ts'
import { NameDialog, type NameDialogSpec } from './NameDialog.tsx'
import { useCatalog } from './useCatalog.ts'

export function CatalogSidebar({ onNavigate }: { onNavigate?: () => void }) {
  const { t } = useI18n()
  const { state, createProject } = useCatalog()
  const navigate = useNavigate()
  const { pathname } = useLocation()
  const currentProject = /^\/(?:experiments|resources|search)\/([^/]+)/.exec(pathname)?.[1]
  const [groupOpen, setGroupOpen] = useState(true)
  const [dialog, setDialog] = useState<NameDialogSpec | null>(null)
  if (state.status !== 'ready') return null
  return (
    <div className="catalog-sidebar">
      <div className="project-group">
        <div className="project-group-head">
          <button
            type="button"
            className="project-group-toggle"
            aria-expanded={groupOpen}
            aria-controls="project-list"
            onClick={() => setGroupOpen(!groupOpen)}
          >
            <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8">
              <path d="M3 7h6l2 2h10v11H3z" />
            </svg>
            <span>{t('nav.projects')}</span>
            <span aria-hidden="true">{groupOpen ? '⌄' : '›'}</span>
          </button>
          <button
            type="button"
            className="ghost icon"
            aria-label={t('catalog.newVehicle')}
            onClick={() =>
              setDialog({
                title: 'catalog.newVehicle',
                okText: 'catalog.create',
                submit: async (name) => {
                  const project = await createProject(name)
                  void navigate(`/experiments/${project.id}`)
                  onNavigate?.()
                },
              })
            }
          >
            +
          </button>
        </div>
        {groupOpen && (
          <div id="project-list" className="project-list" role="region" aria-label={t('nav.projectList')} tabIndex={0}>
            {state.catalog.projects.map((project) => (
              <Link key={project.id} to={`/experiments/${project.id}`} className="project-link"
                  aria-current={project.id === currentProject ? 'page' : undefined} onClick={onNavigate}>
                {project.name}
                {project.archived && <Tag>{t('catalog.archivedTag')}</Tag>}
              </Link>
            ))}
          </div>
        )}
      </div>
      <NameDialog spec={dialog} onClose={() => setDialog(null)} />
    </div>
  )
}
