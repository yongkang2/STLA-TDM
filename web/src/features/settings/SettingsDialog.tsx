import { Action, WidgetButton } from '../../app/Action.tsx'
import { PreferenceSwitch, ViewChoice } from '../../app/Choices.tsx'
import { startTransition, useEffect, useId, useLayoutEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router'
import { getComputer, openDataLocation, type ComputerDetails } from '../../api/computer.ts'
import { errorMessageKey } from '../../api/errorMessages.ts'
import { LayerModal } from '../../app/Layers.tsx'
import { Spring1D, springPresets } from '../../app/spring.ts'
import { tipText } from '../../app/tipText.ts'
import {
  clearRecentSearches, setAppearance, setNotificationsEnabled, showAllTips, tipIds,
  useAppearance, useNotificationsEnabled, useReadTips, useRecentSearches, type Appearance,
} from '../../app/preferences.ts'
import type { MessageKey } from '../../i18n/messages.ts'
import { useI18n } from '../../i18n/useI18n.ts'
import { CopyValueButton } from '../../app/CopyValueButton.tsx'
import { SharedPane } from '../workspace/SharedStatus.tsx'
import { AccountPane } from './AccountPane.tsx'
import { MaintenancePane } from './MaintenancePane.tsx'
import { LocalActivity } from './LocalActivity.tsx'

export type SettingsPane = 'account' | 'shared' | 'notifications' | 'tips' | 'computer' | 'recycle' | 'maintenance'

const paneTitle: Record<SettingsPane, MessageKey> = {
  account: 'settings.pane.account',
  maintenance: 'settings.pane.maintenance',
  shared: 'settings.pane.shared',
  notifications: 'settings.pane.notifications',
  tips: 'settings.pane.tips',
  computer: 'settings.pane.computer',
  recycle: 'settings.pane.recycle',
}

const paneIcons: Record<SettingsPane, string> = {
  account: 'M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM4 21v-2a5 5 0 0 1 5-5h6a5 5 0 0 1 5 5v2',
  maintenance: 'M4 5h16v14H4zM7 12h3l2-4 2 8 2-4h2',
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
  const appearance = useAppearance()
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
      <div className="setting-row" style={{ marginBottom: 'var(--space-md)' }}>
        <div>
          <p className="setting-label">{t('settings.appearance.label')}</p>
          <p className="setting-help">{t('settings.appearance.help')}</p>
        </div>
        <ViewChoice
          label={t('settings.appearance.label')}
          value={appearance}
          onChange={(value) => setAppearance(value as Appearance)}
          items={[
            { value: 'light', label: t('settings.appearance.light') },
            { value: 'dark', label: t('settings.appearance.dark') },
            { value: 'system', label: t('settings.appearance.system') },
          ]}
        />
      </div>
      <dl className="status-details">
        <dt>{t('settings.computer.name')}</dt><dd>{details?.computerName ?? '…'}</dd>
        <dt>{t('settings.computer.user')}</dt><dd>{details?.windowsUser ?? '…'}</dd>
        <dt>{t('settings.computer.data')}</dt>
        <dd className="computer-data-location">
          <span className="computer-data-path">{details?.dataPath ?? '…'}</span>
          <span className="computer-data-actions">
            {details?.dataPath && <CopyValueButton value={details.dataPath} what="path" />}
            <Action intent="inline" size="small" className="computer-open-data"
              onClick={() => { setFailure(undefined); openDataLocation().catch((error: unknown) => setFailure(errorMessageKey(error))) }}>
              <svg aria-hidden="true" width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.65" strokeLinecap="round" strokeLinejoin="round"><path d="M3 9V6a2 2 0 0 1 2-2h5l2 2h7a2 2 0 0 1 2 2v2M3 9h18l-2 11H4z" /></svg>
              {t('settings.computer.openData')}
            </Action>
          </span>
        </dd>
        <dt>{t('settings.computer.version')}</dt><dd>{details?.version ?? '…'}</dd>
      </dl>
      <div className="setting-row computer-recent-row">
        <div>
          <p className="setting-label">{t('settings.computer.recentSearchesLabel')}</p>
          <p className="setting-help" role={cleared && recent.length === 0 ? 'status' : undefined}>
            {cleared && recent.length === 0 ? t('settings.computer.searchesCleared') : t('settings.computer.recentSearchesHelp')}
          </p>
        </div>
        <Action intent="utility" disabled={recent.length === 0}
          onClick={() => { clearRecentSearches(); setCleared(true) }}>
          <svg aria-hidden="true" width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.65" strokeLinecap="round" strokeLinejoin="round"><path d="M3 5v5h5M3 10a9 9 0 1 1 1 7m8-10v5l3 2" /></svg>
          {t('settings.computer.clearSearches')}
        </Action>
      </div>
      {failure && <p role="alert" className="team-error">{t(failure)}</p>}
    </>
  )
}

// Settings (VD-091): a glass dialog with a left pane list. Language, task options and system-wide options are deliberately not here.
export function SettingsDialog({ open, initialPane, onClose, afterClose, isAdmin }: {
  open: boolean
  initialPane: SettingsPane
  onClose: () => void
  afterClose: () => void
  isAdmin: boolean
}) {
  const { t } = useI18n()
  const navigate = useNavigate()
  const groups: readonly (readonly SettingsPane[])[] = isAdmin
    ? [['account', 'notifications', 'tips'], ['shared', 'computer'], ['maintenance', 'recycle']]
    : [['account', 'notifications', 'tips'], ['shared', 'computer']]
  const panes: SettingsPane[] = groups.flat()
  // Keep tab changes local so they do not render the workspace behind the modal.
  const [pane, setPane] = useState(initialPane)
  const [visited, setVisited] = useState<SettingsPane[]>(() => [initialPane])
  const [wasOpen, setWasOpen] = useState(open)
  const [prepared, setPrepared] = useState(false)
  if (open !== wasOpen) {
    setWasOpen(open)
    if (open) {
      setPane(initialPane)
      setVisited([initialPane])
    } else {
      setPrepared(false)
    }
  }
  const current = panes.includes(pane) ? pane : 'account'
  const selectPane = (id: SettingsPane) => {
    setPane(id)
    setVisited(prev => (prev.includes(id) ? prev : [...prev, id]))
  }
  // Prepare the admin pane off the tab-click path. Its lifetime is one settings session.
  useEffect(() => {
    if (!open || !isAdmin) return
    const frame = requestAnimationFrame(() => startTransition(() => setPrepared(true)))
    return () => cancelAnimationFrame(frame)
  }, [open, isAdmin])
  const listRef = useRef<HTMLDivElement>(null)
  const highlightRef = useRef<HTMLSpanElement>(null)
  const springsRef = useRef<{ x: Spring1D; y: Spring1D; w: Spring1D; h: Spring1D } | null>(null)
  const initialized = useRef(false)

  useEffect(() => () => {
    const s = springsRef.current
    if (!s) return
    s.x.stop(); s.y.stop(); s.w.stop(); s.h.stop()
  }, [])

  // Keep a single ResizeObserver for the open session so rapid tab switching never tears it down.
  useEffect(() => {
    if (!open) return
    const list = listRef.current
    if (!list) return
    const syncLayout = () => {
      const s = springsRef.current
      const hl = highlightRef.current
      const active = list.querySelector<HTMLElement>('[aria-selected="true"]')
      if (!s || !hl || !active || !active.offsetWidth || !active.offsetHeight) return
      if (s.x.target !== active.offsetLeft || s.y.target !== active.offsetTop ||
          s.w.target !== active.offsetWidth || s.h.target !== active.offsetHeight) {
        s.x.setImmediate(active.offsetLeft)
        s.y.setImmediate(active.offsetTop)
        s.w.setImmediate(active.offsetWidth)
        s.h.setImmediate(active.offsetHeight)
      }
    }
    const resize = new ResizeObserver(syncLayout)
    resize.observe(list)
    list.querySelectorAll('[role="tab"]').forEach(tab => resize.observe(tab))
    return () => resize.disconnect()
  }, [open, isAdmin])

  // UX-002: Interruptible 4-axis critically damped spring sliding pill for Settings sidebar tabs.
  useLayoutEffect(() => {
    if (!open) {
      initialized.current = false
      return
    }
    const list = listRef.current
    const hl = highlightRef.current
    if (!list || !hl) return
    const active = list.querySelector<HTMLElement>('[aria-selected="true"]')
    if (!active || !active.offsetWidth || !active.offsetHeight) return
    if (!springsRef.current) {
      const cfg = { ...springPresets.criticalNav, precision: 0.1 }
      const x = new Spring1D(0, cfg)
      const y = new Spring1D(0, cfg)
      const w = new Spring1D(0, cfg)
      const h = new Spring1D(0, cfg)
      const apply = () => {
        const el = highlightRef.current
        if (!el) return
        el.style.transform = `translate3d(${x.value}px, ${y.value}px, 0)`
        el.style.width = `${Math.max(0, w.value)}px`
        el.style.height = `${Math.max(0, h.value)}px`
      }
      x.onUpdate(apply); y.onUpdate(apply); w.onUpdate(apply); h.onUpdate(apply)
      springsRef.current = { x, y, w, h }
    }
    const s = springsRef.current
    hl.style.opacity = '1'
    const method = initialized.current ? 'setTarget' : 'setImmediate'
    s.x[method](active.offsetLeft)
    s.y[method](active.offsetTop)
    s.w[method](active.offsetWidth)
    s.h[method](active.offsetHeight)
    initialized.current = true
  }, [open, current])

  const renderPane = (id: SettingsPane) => {
    switch (id) {
      case 'account': return <AccountPane />
      case 'shared': return <SharedPane onClose={onClose} />
      case 'notifications': return <NotificationsPane />
      case 'tips': return <TipsPane />
      case 'computer': return (<><ComputerPane /><LocalActivity /></>)
      case 'maintenance': return <MaintenancePane />
      case 'recycle': return (
        <div className="setting-row">
          <p className="setting-help">{t('settings.recycle.help')}</p>
          <Action intent="primary" onClick={() => { onClose(); void navigate('/recycle-bin') }}>
            {t('settings.recycle.open')}
          </Action>
        </div>
      )
    }
  }

  return (
    <LayerModal open={open} rootClassName="settings-dialog" title={t('account.settings')} footer={null} width={760}
      onCancel={onClose} afterClose={afterClose}>
      <div className="settings-layout">
        <div ref={listRef} role="tablist" aria-orientation="vertical" aria-label={t('settings.panes')} className="settings-panes">
          <span ref={highlightRef} className="settings-pane-highlight" aria-hidden="true" />
          {groups.map((group, groupIndex) => (
            <div key={group[0]} className="settings-pane-group">
              {groupIndex > 0 && <span className="settings-pane-divider" aria-hidden="true" />}
              {group.map(id => {
                const index = panes.indexOf(id)
                return (
                  <WidgetButton part="tab" key={id} role="tab" id={`settings-tab-${id}`} aria-selected={id === current}
                    tabIndex={id === current ? 0 : -1}
                    onKeyDown={event => {
                      const next = { ArrowDown: index + 1, ArrowRight: index + 1, ArrowUp: index - 1,
                        ArrowLeft: index - 1, Home: 0, End: panes.length - 1 }[event.key]
                      if (next === undefined) return
                      event.preventDefault()
                      const target = panes[(next + panes.length) % panes.length]!
                      document.getElementById('settings-tab-' + target)?.focus()
                      selectPane(target)
                    }}
                    aria-controls="settings-panel" className="settings-pane-tab" onClick={() => selectPane(id)}>
                    <svg aria-hidden="true" viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" strokeWidth="1.65" strokeLinecap="round" strokeLinejoin="round"><path d={paneIcons[id]}/></svg>
                    {t(paneTitle[id])}
                  </WidgetButton>
                )
              })}
            </div>
          ))}
        </div>
        <div role="tabpanel" id="settings-panel" aria-labelledby={`settings-tab-${current}`}>
          {open && panes.map(id => {
            const mounted = visited.includes(id) || (id === 'maintenance' && isAdmin && prepared)
            if (!mounted) return null
            return (
              <div key={id} className="settings-panel" hidden={id !== current}>
                <h3>{t(paneTitle[id])}</h3>
                {renderPane(id)}
              </div>
            )
          })}
        </div>
      </div>
    </LayerModal>
  )
}
