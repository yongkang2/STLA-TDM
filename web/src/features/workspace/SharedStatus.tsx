import { Button } from 'antd'
import { useState } from 'react'
import { useNavigate } from 'react-router'
import { errorMessageKey } from '../../api/errorMessages.ts'
import type { SharedFolderState } from '../../api/workspace.ts'
import { LayerDrawer } from '../../app/Layers.tsx'
import type { MessageKey } from '../../i18n/messages.ts'
import { useI18n } from '../../i18n/useI18n.ts'
import { useSync } from '../sync/useSync.ts'
import { useWorkspace } from './useWorkspace.ts'

const stateText: Record<SharedFolderState, MessageKey> = {
  notConfigured: 'shared.state.notConfigured',
  checking: 'shared.state.checking',
  connected: 'shared.state.connected',
  disconnected: 'shared.state.disconnected',
  readOnly: 'shared.state.readOnly',
}

// App bar entry that shows the shared-drive state and opens its details and actions.
export function SharedStatus({ open: controlledOpen, onClose }: { open?: boolean; onClose?: () => void } = {}) {
  const { t, locale } = useI18n()
  const { state, checkNow } = useWorkspace()
  const { status: sync, syncNow } = useSync()
  const navigate = useNavigate()
  const [open, setOpen] = useState(false)
  const [checking, setChecking] = useState(false)
  const [failure, setFailure] = useState<string>()

  if (state.status !== 'ready') return null
  const { workspace } = state
  const waiting = sync?.pending ?? 0
  const attention = (sync?.conflict ?? 0) + (sync?.blocked ?? 0)

  const shown = controlledOpen ?? open
  const close = () => { setOpen(false); onClose?.() }

  const format = (value: string | null) =>
    value ? new Intl.DateTimeFormat(locale, { dateStyle: 'medium', timeStyle: 'medium' }).format(new Date(value)) : t('shared.never')

  const runCheck = async () => {
    setChecking(true)
    setFailure(undefined)
    try {
      await checkNow()
      await syncNow()
    } catch (error) {
      setFailure(t(errorMessageKey(error)))
    } finally {
      setChecking(false)
    }
  }

  return (
    <>
      {controlledOpen === undefined && <button type="button" className="link-button shared-status" aria-haspopup="dialog" onClick={() => setOpen(true)}>
        <span className={`status-dot status-${workspace.state}`} aria-hidden="true" />
        {t('shared.drive')} · {t(stateText[workspace.state])}
        {waiting > 0 && ` · ${t('sync.waitingShort', { count: waiting })}`}
      </button>}
      <LayerDrawer
        open={shown}
        size={420}
        title={t('shared.drive')}
        onClose={close}
        footer={
          <div className="layer-actions">
            <Button onClick={() => void runCheck()} loading={checking} disabled={!workspace.configured}>
              {t('shared.checkNow')}
            </Button>
            <Button
              type="primary"
              onClick={() => {
                close()
                void navigate('/setup')
              }}
            >
              {t('shared.change')}
            </Button>
          </div>
        }
      >
        <dl className="status-details">
          <dt>{t('shared.pathLabel')}</dt>
          <dd>{workspace.sharedPath ?? t('shared.never')}</dd>
          <dt>{t('shared.status')}</dt>
          <dd>{t(stateText[workspace.state])}</dd>
          <dt>{t('shared.lastChecked')}</dt>
          <dd>{format(workspace.checkedAt)}</dd>
          <dt>{t('shared.lastConnected')}</dt>
          <dd>{format(workspace.lastConnectedAt)}</dd>
          <dt>{t('sync.waiting')}</dt>
          <dd>{t('sync.waitingValue', { count: waiting })}</dd>
          {attention > 0 && (
            <>
              <dt>{t('sync.attention')}</dt>
              <dd>{t('sync.attentionValue', { count: attention })}</dd>
            </>
          )}
          <dt>{t('sync.lastSynced')}</dt>
          <dd>{format(sync?.lastSuccessAt ?? null)}</dd>
        </dl>
        <Button href="/api/diagnostics/download" style={{ marginTop: 24 }}>{t('diagnostics.download')}</Button>
        {failure && <p role="alert" className="field-error">{failure}</p>}
      </LayerDrawer>
    </>
  )
}
