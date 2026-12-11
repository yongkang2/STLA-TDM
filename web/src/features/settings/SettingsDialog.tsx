import { Switch } from 'antd'
import { useEffect, useId, useState } from 'react'
import { useNavigate } from 'react-router'
import { getComputer, openDataLocation, type ComputerDetails } from '../../api/computer.ts'
import { errorMessageKey } from '../../api/errorMessages.ts'
import { LayerModal } from '../../app/Layers.tsx'
import { tipText } from '../../app/InlineTip.tsx'
import {
  clearRecentSearches, setNotificationsEnabled, showAllTips, tipIds,
  useNotificationsEnabled, useReadTips, useRecentSearches,
} from '../../app/preferences.ts'
import type { MessageKey } from '../../i18n/messages.ts'
import { useI18n } from '../../i18n/useI18n.ts'
import { CopyValueButton } from '../../app/CopyValueButton.tsx'
import { SharedPane } from '../workspace/SharedStatus.tsx'

export type SettingsPane = 'shared' | 'notifications' | 'tips' | 'computer' | 'recycle'

const paneTitle: Record<SettingsPane, MessageKey> = {
  shared: 'settings.pane.shared',
  notifications: 'settings.pane.notifications',
  tips: 'settings.pane.tips',
  computer: 'settings.pane.computer',
  recycle: 'settings.pane.recycle',
}

function NotificationsPane() {
  const { t } = useI18n()
  const enabled = useNotificationsEnabled()
  const [denied, setDenied] = useState(false)
  const labelId = useId()
  const change = async (on: boolean) => {
    setDenied(false)
    if (!on) return setNotificationsEnabled(false)
    // Permission is asked for only now, when the user turns the switch on.
    const permission = typeof Notification === 'undefined' ? 'denied'
      : Notification.permission === 'default' ? await Notification.requestPermission() : Notification.permission
    if (permission === 'granted') setNotificationsEnabled(true)
    else {
      setNotificationsEnabled(false)
      setDenied(true)
    }
  }
  return (
    <>
      <div className="setting-row">
        <div>
          <p id={labelId} className="setting-label">{t('settings.notifications.switch')}</p>
          <p className="setting-help">{t('settings.notifications.help')}</p>
        </div>
        <Switch checked={enabled} aria-labelledby={labelId} onChange={(on) => void change(on)} />
      </div>
      {denied && <p role="alert" className="setting-denied">{t('settings.notifications.denied')}</p>}
    </>
  )
}

function TipsPane() {
  const { t } = useI18n()
  const read = useReadTips()
  return (
    <>
      <ul className="tip-list">
        {tipIds.map((id) => (
          <li key={id}>
            <div>
              <p className="setting-label">{t(tipText[id].title)}</p>
              <p className="setting-help">{t(tipText[id].body)}</p>
            </div>
            <span className="tip-state">{t(read.includes(id) ? 'settings.tips.read' : 'settings.tips.unread')}</span>
          </li>
        ))}
      </ul>
      <div className="pane-actions">
        <button type="button" className="glass-button" disabled={read.length === 0} onClick={showAllTips}>{t('settings.tips.showAll')}</button>
      </div>
    </>
  )
}

function ComputerPane() {
  const { t } = useI18n()
  const recent = useRecentSearches()
  const [details, setDetails] = useState<ComputerDetails>()
  const [failure, setFailure] = useState<MessageKey>()
  const [cleared, setCleared] = useState(false)
  useEffect(() => {
    const controller = new AbortController()
    getComputer(controller.signal).then(setDetails).catch((error: unknown) => {
      if (!controller.signal.aborted) setFailure(errorMessageKey(error))
    })
    return () => controller.abort()
  }, [])
  return (
    <>
      <dl className="status-details">
        <dt>{t('settings.computer.name')}</dt><dd>{details?.computerName ?? '…'}</dd>
        <dt>{t('settings.computer.user')}</dt><dd>{details?.windowsUser ?? '…'}</dd>
        <dt>{t('settings.computer.data')}</dt><dd>{details?.dataPath ?? '…'}{details?.dataPath && <> <CopyValueButton value={details.dataPath} what="path" /></>}</dd>
        <dt>{t('settings.computer.version')}</dt><dd>{details?.version ?? '…'}</dd>
      </dl>
      <div className="layer-actions pane-actions">
        <button type="button" className="glass-button" disabled={recent.length === 0}
          onClick={() => { clearRecentSearches(); setCleared(true) }}>
          {t('settings.computer.clearSearches')}
        </button>
        <button type="button" className="glass-button"
          onClick={() => { setFailure(undefined); openDataLocation().catch((error: unknown) => setFailure(errorMessageKey(error))) }}>
          {t('settings.computer.openData')}
        </button>
      </div>
      {cleared && recent.length === 0 && <p role="status" className="setting-help">{t('settings.computer.searchesCleared')}</p>}
      {failure && <p role="alert" className="team-error">{t(failure)}</p>}
    </>
  )
}

// Settings (VD-091): a glass dialog with a left pane list. Language, task options and system-wide options are deliberately not here.
export function SettingsDialog({ open, pane, onPane, onClose, isAdmin }: {
  open: boolean
  pane: SettingsPane
  onPane: (pane: SettingsPane) => void
  onClose: () => void
  isAdmin: boolean
}) {
  const { t } = useI18n()
  const navigate = useNavigate()
  const panes: SettingsPane[] = ['shared', 'notifications', 'tips', 'computer', ...(isAdmin ? ['recycle' as const] : [])]
  const current = panes.includes(pane) ? pane : 'shared'
  return (
    <LayerModal open={open} rootClassName="settings-dialog" title={t('account.settings')} footer={null} width={760} onCancel={onClose}>
      <div className="settings-layout">
        <div role="tablist" aria-orientation="vertical" aria-label={t('settings.panes')} className="settings-panes">
          {panes.map((id) => (
            <button key={id} type="button" role="tab" id={`settings-tab-${id}`} aria-selected={id === current}
              aria-controls="settings-panel" className="settings-pane-tab" onClick={() => onPane(id)}>
              {t(paneTitle[id])}
            </button>
          ))}
        </div>
        <div role="tabpanel" id="settings-panel" aria-labelledby={`settings-tab-${current}`} className="settings-panel">
          <h3>{t(paneTitle[current])}</h3>
          {current === 'shared' && <SharedPane onClose={onClose} />}
          {current === 'notifications' && <NotificationsPane />}
          {current === 'tips' && <TipsPane />}
          {current === 'computer' && <ComputerPane />}
          {current === 'recycle' && (
            <>
              <p className="setting-help">{t('settings.recycle.help')}</p>
              <div className="pane-actions">
                <button type="button" className="glass-button glass-button-primary" onClick={() => { onClose(); void navigate('/recycle-bin') }}>
                  {t('settings.recycle.open')}
                </button>
              </div>
            </>
          )}
        </div>
      </div>
    </LayerModal>
  )
}
