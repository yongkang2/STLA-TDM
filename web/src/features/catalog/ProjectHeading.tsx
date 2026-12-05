import { Dropdown } from 'antd'
import { useState } from 'react'
import type { ProjectView } from '../../api/catalog.ts'
import { useI18n } from '../../i18n/useI18n.ts'
import { useTeam } from '../team/useTeam.ts'
import { NameDialog, type NameDialogSpec } from './NameDialog.tsx'
import { useCatalog } from './useCatalog.ts'

export function ProjectHeading({ project }: { project: ProjectView }) {
  const { t } = useI18n()
  const { state } = useTeam()
  const { change } = useCatalog()
  const [dialog, setDialog] = useState<NameDialogSpec | null>(null)
  const canRename = !project.archived && state.status === 'ready' &&
    state.team.state === 'approved' && state.team.role === 'admin' && !state.team.offline

  const rename = () => setDialog({
    title: 'project.renameTitle',
    okText: 'catalog.renameTitle',
    initial: project.name,
    nameHelp: 'project.renameHelp',
    conflictMessage: 'project.renameConflict',
    submit: (name) => change('project', project.id, project.id, { name }, project.version),
  })

  return (
    <>
      <div className="project-heading">
        <div>
          <h1>{project.name}</h1>
          <p className="project-description">{project.description || t('project.noDescription')}</p>
        </div>
        {canRename && (
          <Dropdown trigger={['click']} menu={{ items: [{ key: 'rename', label: t('catalog.renameTitle'), onClick: rename }] }}>
            <button type="button" className="glass-button project-actions" aria-label={t('project.actions')} aria-haspopup="menu">
              <svg aria-hidden="true" viewBox="0 0 20 20" fill="currentColor">
                <circle cx="4" cy="10" r="1.4" /><circle cx="10" cy="10" r="1.4" /><circle cx="16" cy="10" r="1.4" />
              </svg>
            </button>
          </Dropdown>
        )}
      </div>
      <NameDialog spec={canRename ? dialog : null} onClose={() => setDialog(null)} />
    </>
  )
}
