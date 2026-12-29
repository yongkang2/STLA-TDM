import { Action } from '../../app/Action.tsx'
import { Dropdown } from 'antd'
import { MenuIcon } from '../../app/ContextMenu.tsx'
import { useState } from 'react'
import { useNavigate } from 'react-router'
import type { ProjectView } from '../../api/catalog.ts'
import type { RecycleTarget } from '../../api/recycle.ts'
import { useI18n } from '../../i18n/useI18n.ts'
import { useTeam } from '../team/useTeam.ts'
import { NameDialog, type NameDialogSpec } from './NameDialog.tsx'
import { ProjectIcon } from './ProjectIcon.tsx'
import { RecycleDialog } from './RecycleDialog.tsx'
import { projectEditDialog } from './projectDialog.ts'
import { useCatalog } from './useCatalog.ts'

export function ProjectHeading({ project }: { project: ProjectView }) {
  const { t } = useI18n()
  const { state } = useTeam()
  const { change, refresh } = useCatalog()
  const navigate = useNavigate()
  const [dialog, setDialog] = useState<NameDialogSpec | null>(null)
  const [recycle, setRecycle] = useState<{ target: RecycleTarget; open: boolean }>()
  const canManage = state.status === 'ready' &&
    state.team.state === 'approved' && state.team.role === 'admin' && !state.team.offline

  return (
    <>
      <div className="project-heading">
        <div className="project-identity">
          <span className="project-identity-icon" aria-hidden="true"><ProjectIcon key={project.icon} icon={project.icon} /></span>
          <div>
            <h1 tabIndex={0}>{project.name}</h1>
            <p className="project-description">{project.description || t('project.noDescription')}</p>
          </div>
        </div>
        {canManage && (
          <Dropdown trigger={['click']} menu={{ items: [
            ...(project.archived ? [] : [{ key: 'edit', icon: <MenuIcon action="edit" />, label: t('project.edit') + '…', onClick: () => setDialog(projectEditDialog(project, change)) }]),
            { key: 'recycle', icon: <MenuIcon action="delete" />, danger: true, label: t('recycle.move') + '…',
              onClick: () => setRecycle({ open: true, target: { projectId: project.id, name: project.name, version: project.version } }) },
          ] }}>
            <Action intent="icon" className="project-actions" aria-label={t('project.actions')} aria-haspopup="menu">
              <svg aria-hidden="true" viewBox="0 0 20 20" fill="currentColor">
                <circle cx="4" cy="10" r="1.4" /><circle cx="10" cy="10" r="1.4" /><circle cx="16" cy="10" r="1.4" />
              </svg>
            </Action>
          </Dropdown>
        )}
      </div>
      <NameDialog spec={canManage && !project.archived ? dialog : null} onClose={() => setDialog(null)} />
      {canManage && recycle && <RecycleDialog open={recycle.open} target={recycle.target}
        onClose={() => setRecycle((current) => current && { ...current, open: false })}
        afterClose={() => setRecycle((current) => current?.open ? current : undefined)}
        onChanged={(committed) => {
          if (committed) void navigate('/overview', { replace: true })
          void refresh().catch(() => undefined)
        }} />}
    </>
  )
}
