import { Dropdown } from 'antd'
import { useState } from 'react'
import { useNavigate } from 'react-router'
import type { ProjectView } from '../../api/catalog.ts'
import type { RecycleTarget } from '../../api/recycle.ts'
import { useI18n } from '../../i18n/useI18n.ts'
import { useTeam } from '../team/useTeam.ts'
import { NameDialog, type NameDialogSpec } from './NameDialog.tsx'
import { RecycleDialog } from './RecycleDialog.tsx'
import { useCatalog } from './useCatalog.ts'

export function ProjectHeading({ project }: { project: ProjectView }) {
  const { t } = useI18n()
  const { state } = useTeam()
  const { change, refresh } = useCatalog()
  const navigate = useNavigate()
  const [dialog, setDialog] = useState<NameDialogSpec | null>(null)
  const [recycle, setRecycle] = useState<RecycleTarget>()
  const canManage = state.status === 'ready' &&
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
        {canManage && (
          <Dropdown trigger={['click']} menu={{ items: [
            ...(project.archived ? [] : [{ key: 'rename', label: t('catalog.renameTitle'), onClick: rename }]),
            { key: 'recycle', danger: true, label: t('recycle.move'), onClick: () => setRecycle({ projectId: project.id, name: project.name, version: project.version }) },
          ] }}>
            <button type="button" className="glass-button project-actions" aria-label={t('project.actions')} aria-haspopup="menu">
              <svg aria-hidden="true" viewBox="0 0 20 20" fill="currentColor">
                <circle cx="4" cy="10" r="1.4" /><circle cx="10" cy="10" r="1.4" /><circle cx="16" cy="10" r="1.4" />
              </svg>
            </button>
          </Dropdown>
        )}
      </div>
      <NameDialog spec={canManage && !project.archived ? dialog : null} onClose={() => setDialog(null)} />
      {canManage && recycle && <RecycleDialog target={recycle} onClose={() => setRecycle(undefined)} onChanged={(committed) => {
        if (committed) void navigate('/overview', { replace: true })
        void refresh().catch(() => undefined)
      }} />}
    </>
  )
}
