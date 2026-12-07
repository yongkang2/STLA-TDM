import { Button } from 'antd'
import { useState } from 'react'
import { useNavigate } from 'react-router'
import { errorMessageKey } from '../../api/errorMessages.ts'
import type { SharedFolderState } from '../../api/workspace.ts'
import { LayerDrawer } from '../../app/Layers.tsx'
import type { MessageKey } from '../../i18n/messages.ts'
import { useI18n } from '../../i18n/useI18n.ts'
import { useSync } from '../sync/useSync.ts'
import { useTeam } from '../team/useTeam.ts'
import { useWorkspace } from './useWorkspace.ts'

const stateText: Record<SharedFolderState, MessageKey> = {
  notConfigured: 'shared.state.notConfigured',
  checking: 'shared.state.checking',
  connected: 'shared.state.connected',
  disconnected: 'shared.state.disconnected',
  readOnly: 'shared.state.readOnly',
}

export function SharedStatus({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { t, locale } = useI18n()
  const { state, checkNow } = useWorkspace()
  const { status: sync, syncNow } = useSync()
  const { refresh: refreshTeam } = useTeam()
  const navigate = useNavigate()
  const [checking, setChecking] = useState(false)
  const [failure, setFailure] = useState<MessageKey>()

  if (state.status !== 'ready') return null
  const { workspace } = state
  const attention = (sync?.conflict ?? 0) + (sync?.blocked ?? 0)

  const format = (value: string | null) =>
    value ? new Intl.DateTimeFormat(locale, { dateStyle: 'medium', timeStyle: 'medium' }).format(new Date(value)) : t('shared.never')

  const runCheck = async () => {
    setChecking(true)
    setFailure(undefined)
    try {
      await checkNow()
      await refreshTeam()
      await syncNow()
    } catch (error) {
      setFailure(errorMessageKey(error))
    } finally {
      setChecking(false)
    }
  }

  return (
    <LayerDrawer
      open={open}
      rootClassName="shared-glass-drawer"
      size={420}
      title={t('shared.drive')}
      onClose={onClose}
      footer={
        <div className="layer-actions">
          <button className="glass-button" type="button" onClick={() => void runCheck()} disabled={!workspace.configured || checking}>
            {t(checking ? 'shared.state.checking' : 'shared.checkNow')}
          </button>
          <button
            className="glass-button glass-button-primary"
            type="button"
            onClick={() => {
              onClose()
              void navigate('/setup')
            }}
          >
            {t('shared.change')}
          </button>
        </div>
      }
    >
      <dl className="status-details">
        <dt>{t('shared.pathLabel')}</dt>
        <dd>{workspace.sharedPath ?? t('shared.never')}</dd>
        <dt>{t('shared.status')}</dt>
        <dd><span role="status"><span className={`status-dot status-${workspace.state}`} aria-hidden="true" /> {t(stateText[workspace.state])}</span></dd>
        <dt>{t('shared.lastChecked')}</dt>
        <dd>{format(workspace.checkedAt)}</dd>
        <dt>{t('shared.lastConnected')}</dt>
        <dd>{format(workspace.lastConnectedAt)}</dd>
        {sync && (
          <>
            <dt>{t('sync.waiting')}</dt>
            <dd>{t('sync.waitingValue', { count: sync.pending })}</dd>
          </>
        )}
        {attention > 0 && (
          <>
            <dt>{t('sync.attention')}</dt>
            <dd>{t('sync.attentionValue', { count: attention })}</dd>
          </>
        )}
        {Boolean(sync?.recycledProjectBlocked) && (
          <>
            <dt>{t('error.project-recycled')}</dt>
            <dd>{t('ledger.sync.projectRecycled')}</dd>
          </>
        )}
        <dt>{t('sync.lastSynced')}</dt>
        <dd>{format(sync?.lastSuccessAt ?? null)}</dd>
      </dl>
      <Button href="/api/diagnostics/download" style={{ marginTop: 24 }}>{t('diagnostics.download')}</Button>
      {failure && <p role="alert" className="team-error">{t(failure)}</p>}
    </LayerDrawer>
  )
}
