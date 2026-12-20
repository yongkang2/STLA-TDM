import { Action, WidgetButton } from '../../app/Action.tsx'
import { PreferenceSwitch } from '../../app/Choices.tsx'
import { useEffect, useId, useLayoutEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router'
import { getComputer, openDataLocation, type ComputerDetails } from '../../api/computer.ts'
import { errorMessageKey } from '../../api/errorMessages.ts'
import { LayerModal } from '../../app/Layers.tsx'
import { Spring1D, springPresets } from '../../app/spring.ts'
import { tipText } from '../../app/tipText.ts'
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

const paneIcons: Record<SettingsPane, string> = {
  shared: 'M3 14 6 5h12l3 9v5H3zM3 14h18m-4 2.5h1',
  notifications: 'M5 10a7 7 0 0 1 14 0v4l2 3H3l2-3zM10 20q2 2 4 0',
  tips: 'M9 16C9 13 5 13 5 9a7 7 0 1 1 14 0c0 4-4 4-4 7zM9 19h6m-5 3h4',
  computer: 'M3 4h18v13H3zM12 17v3m-4 0h8',
  recycle: 'M4 6h16M9 6V3h6v3M6 6l1 15h10l1-15M10 10v7m4-7v7',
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
        <PreferenceSwitch labelledBy={labelId} checked={enabled} onChange={change} />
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
        <Action intent="utility" disabled={read.length === 0} onClick={showAllTips}>{t('settings.tips.showAll')}</Action>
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
        <Action intent="utility" disabled={recent.length === 0}
          onClick={() => { clearRecentSearches(); setCleared(true) }}>
          {t('settings.computer.clearSearches')}
        </Action>
        <Action intent="utility"
          onClick={() => { setFailure(undefined); openDataLocation().catch((error: unknown) => setFailure(errorMessageKey(error))) }}>
          {t('settings.computer.openData')}
        </Action>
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
  const listRef = useRef<HTMLDivElement>(null)
  const highlightRef = useRef<HTMLSpanElement>(null)
  const springY = useRef<Spring1D | null>(null)
  const springX = useRef<Spring1D | null>(null)
  const initialized = useRef(false)

  useEffect(() => () => {
    springY.current?.stop()
    springX.current?.stop()
  }, [])

  // UX-002: Critically damped spring sliding indicator for Settings sidebar tabs.
  useLayoutEffect(() => {
    if (!open) {
      initialized.current = false
      return
    }
    const list = listRef.current
    const hl = highlightRef.current
    if (!list || !hl) return
    const active = list.querySelector<HTMLElement>('[aria-selected="true"]')
    if (!active) return
    // Layout coordinates exclude the dialog's entrance scale. Tabs wrap on narrow displays.
    const x = springX.current ??= new Spring1D(0, { ...springPresets.criticalNav, precision: 0.1 })
    const y = springY.current ??= new Spring1D(0, { ...springPresets.criticalNav, precision: 0.1 })
    const apply = () => { hl.style.transform = `translate3d(${x.value}px, ${y.value}px, 0)` }
    x.onUpdate(apply)
    y.onUpdate(apply)
    const align = (animate: boolean) => {
      if (!active.offsetWidth || !active.offsetHeight) return
      hl.style.width = `${active.offsetWidth}px`
      hl.style.height = `${active.offsetHeight}px`
      hl.style.opacity = '1'
      const method = animate && initialized.current ? 'setTarget' : 'setImmediate'
      x[method](active.offsetLeft)
      y[method](active.offsetTop)
      initialized.current = true
    }
    align(true)
    const resize = new ResizeObserver(() => {
      if (x.target !== active.offsetLeft || y.target !== active.offsetTop ||
          hl.offsetWidth !== active.offsetWidth || hl.offsetHeight !== active.offsetHeight) align(false)
    })
    resize.observe(list)
    list.querySelectorAll('[role="tab"]').forEach(tab => resize.observe(tab))
    return () => resize.disconnect()
  }, [open, current])

  return (
    <LayerModal open={open} rootClassName="settings-dialog" title={t('account.settings')} footer={null} width={760} onCancel={onClose}>
      <div className="settings-layout">
        <div ref={listRef} role="tablist" aria-orientation="vertical" aria-label={t('settings.panes')} className="settings-panes">
          <span ref={highlightRef} className="settings-pane-highlight" aria-hidden="true" />
          {panes.map((id, index) => (
            <WidgetButton part="tab" key={id} role="tab" id={`settings-tab-${id}`} aria-selected={id === current}
              tabIndex={id === current ? 0 : -1}
              onKeyDown={event => {
                const next = { ArrowDown: index + 1, ArrowRight: index + 1, ArrowUp: index - 1,
                  ArrowLeft: index - 1, Home: 0, End: panes.length - 1 }[event.key]
                if (next === undefined) return
                event.preventDefault()
                const target = panes[(next + panes.length) % panes.length]!
                document.getElementById('settings-tab-' + target)?.focus()
                onPane(target)
              }}
              aria-controls="settings-panel" className="settings-pane-tab" onClick={() => onPane(id)}>
              <svg aria-hidden="true" viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" strokeWidth="1.65" strokeLinecap="round" strokeLinejoin="round"><path d={paneIcons[id]}/></svg>
              {t(paneTitle[id])}
            </WidgetButton>
          ))}
        </div>
        <div key={current} role="tabpanel" id="settings-panel" aria-labelledby={`settings-tab-${current}`} className="settings-panel">
          <h3>{t(paneTitle[current])}</h3>
          {current === 'shared' && <SharedPane onClose={onClose} />}
          {current === 'notifications' && <NotificationsPane />}
          {current === 'tips' && <TipsPane />}
          {current === 'computer' && <ComputerPane />}
          {current === 'recycle' && (
            <>
              <p className="setting-help">{t('settings.recycle.help')}</p>
              <div className="pane-actions">
                <Action intent="primary" onClick={() => { onClose(); void navigate('/recycle-bin') }}>
                  {t('settings.recycle.open')}
                </Action>
              </div>
            </>
          )}
        </div>
      </div>
    </LayerModal>
  )
}
