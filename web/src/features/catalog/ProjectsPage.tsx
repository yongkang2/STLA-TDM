import { useState, type CSSProperties } from 'react'
import { Link, useNavigate } from 'react-router'
import { Action } from '../../app/Action.tsx'
import { EmptyState } from '../../app/EmptyState.tsx'
import { RollingNumber, RollingText } from '../../app/RollingNumber.tsx'
import { useI18n } from '../../i18n/useI18n.ts'
import { NameDialog, type NameDialogSpec } from './NameDialog.tsx'
import { ProjectIcon } from './ProjectIcon.tsx'
import { projectCreateDialog } from './projectDialog.ts'
import { useCatalog } from './useCatalog.ts'

export function ProjectsPage() {
  const { t, locale } = useI18n()
  const navigate = useNavigate()
  const { state, createProject } = useCatalog()
  const [dialog, setDialog] = useState<NameDialogSpec | null>(null)
  const projects = state.status === 'ready' ? state.catalog.projects : []
  const openCreate = () => {
    setDialog(projectCreateDialog(createProject, (project) => {
      void navigate(`/experiments/${encodeURIComponent(project.id)}`)
    }))
  }

  return (
    <div className="projects-page">
      <header className="overview-head projects-head">
        <div>
          <h1>
            {t('overview.projects')}{' '}
            <small><RollingNumber value={projects.length} /></small>
          </h1>
        </div>
        <Action intent="primary" onClick={openCreate}>
          {t('catalog.newVehicle')}
        </Action>
      </header>

      <section className="project-cards" role="region" aria-label={t('overview.projects')}>
        {projects.length === 0 ? (
          <EmptyState
            title={t('projects.empty')}
            description={t('projects.emptyHint')}
            action={
              <Action intent="primary" onClick={openCreate}>
                {t('catalog.newVehicle')}
              </Action>
            }
          />
        ) : (
          <ul>
            {projects.map((project, index) => (
              <li
                key={project.id}
                className="project-card-item"
                style={{ '--card-index': Math.min(index, 7) } as CSSProperties}
              >
                <Link to={`/experiments/${encodeURIComponent(project.id)}`} className="project-card">
                  <span className="project-card-top" aria-hidden="true">
                    <span className="project-card-icon"><ProjectIcon icon={project.icon} /></span>
                    <svg className="project-card-arrow" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.65">
                      <path d="M5 12h14 m-6-6 6 6-6 6" />
                    </svg>
                  </span>
                  <span className="project-card-text">
                    <span className="project-card-name">{project.name}</span>
                    <span className="project-card-count project-card-description">{project.description || t('project.noDescription')}</span>
                    <span className="project-card-count">
                      <RollingText format={(a, b) => t('overview.summary', { records: a, files: b })} values={[project.recordCount ?? 0, project.fileCount ?? 0]} />
                    </span>
                    <span className="project-card-count">
                      {project.updatedAt
                        ? t('overview.updated', { date: new Intl.DateTimeFormat(locale, { dateStyle: 'medium' }).format(new Date(project.updatedAt)) })
                        : t('overview.noUpdate')}
                    </span>
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </section>

      <NameDialog spec={dialog} onClose={() => setDialog(null)} />
    </div>
  )
}
