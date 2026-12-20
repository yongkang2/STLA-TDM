import { Action, WidgetButton } from './Action.tsx'
import { Dropdown } from 'antd'
import { MenuIcon } from './ContextMenu.tsx'
import { Material } from './Material.tsx'
import { StatusAlert as Alert } from './StatusAlert.tsx'
import { Suspense, useEffect, useLayoutEffect, useRef, useState, type CSSProperties } from 'react'
import { Link, NavLink, Outlet, useLocation, useMatch, useNavigate } from 'react-router'
import { errorMessageKey } from '../api/errorMessages.ts'
import wordmark from '../assets/stellantis-wordmark-light.png'
import { LanguageToggle } from '../i18n/LanguageToggle.tsx'
import { useI18n } from '../i18n/useI18n.ts'
import type { MessageKey } from '../i18n/messages.ts'
import { useAuth } from '../features/account/useAuth.ts'
import { CatalogSidebar } from '../features/catalog/CatalogSidebar.tsx'
import { useCatalog } from '../features/catalog/useCatalog.ts'
import { useTeam } from '../features/team/useTeam.ts'
import { gearIcon } from '../features/settings/gearIcon.tsx'
import { SettingsDialog, type SettingsPane } from '../features/settings/SettingsDialog.tsx'
import { useWorkspace } from '../features/workspace/useWorkspace.ts'
import { LayerDrawer } from './Layers.tsx'
import { NavigationHighlight } from './NavigationHighlight.tsx'
import { notifyInBackground } from './notify.ts'
import { SidebarResize } from './SidebarResize.tsx'
import { LoadingSkeleton } from './LoadingSkeleton.tsx'
import { reducedMotion, revealSection } from './motion.ts'
import { setSidebarCollapsed, useSidebarCollapsed } from './preferences.ts'

function ToolbarDate() {
  const [today, setToday] = useState(() => new Date())
  useEffect(() => {
    const timer = window.setInterval(() => setToday(new Date()), 60_000)
    return () => window.clearInterval(timer)
  }, [])
  const date = `${today.getFullYear()}.${String(today.getMonth() + 1).padStart(2, '0')}.${String(today.getDate()).padStart(2, '0')}`
  return <time dateTime={date.replaceAll('.', '-')}>{date}</time>
}

export function AppShell() {
  const { t } = useI18n()
  const { state, signOut } = useAuth()
  const { state: team } = useTeam()
  const { state: workspace } = useWorkspace()
  const { state: catalog } = useCatalog()
  const navigate = useNavigate()
  const { pathname } = useLocation()
  const projectId = /^\/(?:experiments|resources|search)\/([^/]+)/.exec(pathname)?.[1]
  const pageKey = projectId ? `project:${projectId}` : pathname
  const page = useRef<HTMLDivElement>(null)
  const setup = useMatch('/setup')
  const joining = useMatch('/join')
  const [navOpen, setNavOpen] = useState(false)
  const collapsed = useSidebarCollapsed()
  const [sidebarWidth, setSidebarWidth] = useState(238)
  const [resizing, setResizing] = useState(false)
  const [settings, setSettings] = useState<{ open: boolean; pane: SettingsPane }>({ open: false, pane: 'shared' })
  const [signingOut, setSigningOut] = useState(false)
  const [signOutError, setSignOutError] = useState<MessageKey>()
  const [narrow, setNarrow] = useState(() => window.matchMedia('(max-width: 1023px)').matches)
  const toolbar = useRef<HTMLElement>(null)
  useLayoutEffect(() => {
    const bar = toolbar.current
    if (!bar) return
    const update = () => bar.toggleAttribute('data-scrolled', window.scrollY > 12)
    update()
    window.addEventListener('scroll', update, { passive: true })
    return () => window.removeEventListener('scroll', update)
  }, [setup, joining])
  useEffect(() => {
    const media = window.matchMedia('(max-width: 1023px)')
    const change = () => {
      setNarrow(media.matches)
      setNavOpen(false)
    }
    media.addEventListener('change', change)
    return () => {
      media.removeEventListener('change', change)
    }
  }, [])
  const lastPage = useRef(pageKey)
  useLayoutEffect(() => {
    if (lastPage.current === pageKey) return
    lastPage.current = pageKey
    const animation = revealSection(page.current)
    return () => animation?.cancel()
  }, [pageKey])
  useLayoutEffect(() => {
    document.documentElement.classList.add('shell-light')
    return () => document.documentElement.classList.remove('shell-light')
  }, [])
  const approved = team.status === 'ready' && team.team.state === 'approved'
  const teamState = team.status === 'ready' ? team.team.state : undefined
  const previousTeamState = useRef(teamState)
  useEffect(() => {
    const before = previousTeamState.current
    previousTeamState.current = teamState
    if (before === 'pending' && teamState === 'approved') notifyInBackground('STLA-TDM', t('notify.approved'))
    if (before === 'pending' && teamState === 'rejected') notifyInBackground('STLA-TDM', t('notify.rejected'))
  }, [teamState, t])
  const administrator = approved && team.team.role === 'admin'
  const admin = administrator && !team.team.offline
  const canCollapse = !narrow && 'popover' in HTMLElement.prototype
  const rail = canCollapse && collapsed
  const contentRef = useRef<HTMLElement>(null)
  const slide = useRef<Animation | null>(null)
  const toggleSidebar = () => {
    const nextCollapsed = !collapsed
    const content = contentRef.current
    const offset = content && slide.current?.playState === 'running'
      ? new DOMMatrixReadOnly(getComputedStyle(content).transform).m41 : 0
    slide.current?.cancel()
    const delta = offset + (nextCollapsed ? sidebarWidth - 64 : 64 - sidebarWidth)
    setSidebarCollapsed(nextCollapsed)
    // UX-001: Single layout pass + pure GPU compositor slide on workspace content (0 per-frame table reflows).
    if (!reducedMotion() && content?.animate) {
      slide.current = content.animate(
        [{ transform: `translate3d(${delta}px, 0, 0)` }, { transform: 'translate3d(0, 0, 0)' }],
        { duration: 180, easing: 'cubic-bezier(0.22, 1, 0.36, 1)' },
      )
    }
  }
  const displayName = state.status === 'authenticated' ? state.account.displayName : ''
  const role = t(administrator ? 'team.role.admin' : 'team.role.member')
  const project = catalog.status === 'ready' ? catalog.catalog.projects.find((p) => p.id === projectId) : undefined
  const openSettings = (pane: SettingsPane) => {
    setNavOpen(false)
    setSettings({ open: true, pane })
  }

  const leave = async () => {
    setSigningOut(true)
    setSignOutError(undefined)
    try {
      await signOut()
    } catch (error) {
      setSignOutError(errorMessageKey(error))
    } finally {
      setSigningOut(false)
    }
  }
  if (setup || joining) {
    return (
      <div className="team-entry-shell">
        <header className="team-entry-header">
          {signOutError && <p className="team-error" role="alert">{t(signOutError)}</p>}
          {approved
            ? <Link className="team-entry-link" to="/overview">{t('nav.overview')}</Link>
            : <Action intent="utility" disabled={signingOut} onClick={() => void leave()}>{t('auth.signOut')}</Action>}
        </header>
        <main className="team-entry-main"><Suspense fallback={<LoadingSkeleton />}><Outlet /></Suspense></main>
      </div>
    )
  }
  const navigation = (
    <>
      <div className="sidebar-brand">
        <span className="brand-mark" role="img" aria-label={t('brand.stellantis')} aria-hidden={rail || undefined}>
          <span className="brand-glyph" style={{ '--wordmark': `url(${wordmark})` } as CSSProperties} />
        </span>
        {canCollapse && (
          <Action intent="icon" size="small" className="sidebar-toggle"
            aria-label={t(rail ? 'nav.expandSidebar' : 'nav.collapseSidebar')}
            aria-expanded={!rail} aria-controls="sidebar-navigation"
            onClick={toggleSidebar}
          >
            <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.65">
              <rect x="3" y="5" width="18" height="14" rx="2" /><path d="M9 5v14" />
            </svg>
          </Action>
        )}
      </div>
      <div className="workspace-navigation" id="sidebar-navigation">
        <NavigationHighlight />
        <nav aria-label={t('nav.label')} className="primary-nav">
          <NavLink to="/overview" className="nav-item" onClick={() => setNavOpen(false)} aria-label={t('nav.overview')}>
            <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.65">
              <rect x="4" y="4" width="16" height="16" rx="2" /><path d="M4 10h16M10 10v10" />
            </svg>
            <span className="navigation-label">{t('nav.overview')}</span>
          </NavLink>
        </nav>
        {approved && state.status === 'authenticated' && (
          <CatalogSidebar key={state.account.id} accountId={state.account.id} currentProject={projectId} rail={rail} onNavigate={() => setNavOpen(false)} />
        )}
      </div>
      <div className="account-row">
        <Dropdown
          trigger={['click']}
          menu={{
            items: [
              ...(administrator
                ? [
                    {
                      key: 'team',
                      icon: <MenuIcon action="team" />,
                      label: <>{t('nav.team')}{!admin && <small className="disabled-reason">{t('menu.offlineReason')}</small>}</>,
                      disabled: !admin,
                      onClick: () => {
                        setNavOpen(false)
                        void navigate('/team')
                      },
                    },
                  ]
                : []),
              { key: 'out', icon: <MenuIcon action="logout" />, label: t('auth.signOut'), disabled: signingOut, onClick: () => void leave() },
            ],
          }}
        >
          <WidgetButton part="menu" className="ghost account-trigger" aria-label={t('account.menu')}
            aria-description={[displayName, role].filter(Boolean).join(', ')}>
            <span className="account-avatar" aria-hidden="true">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.65" strokeLinecap="round" strokeLinejoin="round">
                {administrator ? (
                  <>
                    <circle cx="9" cy="7" r="3.25" />
                    <path d="M2.5 19v-2a5 5 0 0 1 5-5h3a5 5 0 0 1 2 .42M17 12l4 1.65v2.7c0 3-2 4.83-4 5.65-2-.82-4-2.65-4-5.65v-2.7L17 12Z" />
                  </>
                ) : (
                  <><circle cx="12" cy="7.5" r="3.5" /><path d="M5 20v-2a5 5 0 0 1 5-5h4a5 5 0 0 1 5 5v2" /></>
                )}
              </svg>
            </span>
            <span className="navigation-label">{displayName}<small>{role}</small></span>
          </WidgetButton>
        </Dropdown>
        <Action intent="icon" className="icon account-gear" aria-label={t('account.settings')} onClick={() => openSettings('notifications')}>{gearIcon}</Action>
      </div>
    </>
  )
  return (
    <>
      <div className="prototype-workspace" data-rail={rail || undefined} data-resizing={resizing || undefined}
        style={{ '--workspace-nav-width': `${narrow ? 0 : rail ? 64 : sidebarWidth}px` } as CSSProperties}>
        {!narrow && (
          <aside id="sidebar" className="sidebar glass-surface">
            {navigation}
            {!rail && <SidebarResize width={sidebarWidth} onResize={setSidebarWidth} onDrag={setResizing} />}
          </aside>
        )}
        <div className="workspace-content">
          <header ref={toolbar} className="topbar glass-surface">
            <Material surface="toolbar" />
            {narrow && (
              <Action intent="icon"
                className="icon"
                aria-label={t('nav.showSidebar')}
                aria-expanded={navOpen}
                aria-controls="sidebar"
                onClick={() => setNavOpen(true)}
              >
                <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.65"><path d="M3 5h18v14H3z M9 5v14" /></svg>
              </Action>
            )}
            <nav className="toolbar-crumb" aria-label={t('workspace.breadcrumb')}>
              <span>STLA-TDM</span>
              <span aria-hidden="true">/</span>
              <span key={pageKey} className="crumb-destination" tabIndex={project ? 0 : undefined}>{project?.name ?? t(pathname === '/team' ? 'nav.team' : pathname === '/recycle-bin' ? 'nav.recycleBin' : 'nav.overview')}</span>
            </nav>
            <div className="header-right">
              <ToolbarDate />
              <LanguageToggle />
            </div>
          </header>
          <main ref={contentRef}>
            <div className="page">
              {signOutError && <Alert type="error" role="alert" title={t(signOutError)} closable onClose={() => setSignOutError(undefined)} />}
              {workspace.status === 'ready' && ['disconnected', 'readOnly'].includes(workspace.workspace.state) && (
                <Alert role="status" type="warning" showIcon title={<>{t('workspace.unreachable')} <Action intent="inline" className="link-button" onClick={() => openSettings('shared')}>{t('shared.drive')}</Action></>} />
              )}
              <div ref={page}><Suspense fallback={<LoadingSkeleton />}><Outlet /></Suspense></div>
            </div>
          </main>
        </div>
      </div>
      {narrow && (
        <LayerDrawer
          placement="left"
          open={navOpen}
          title={t('nav.label')}
          size={300}
          onClose={() => setNavOpen(false)}
        >
          <aside id="sidebar" className="navigation-drawer">
            {navigation}
          </aside>
        </LayerDrawer>
      )}
      {approved && (
        <SettingsDialog open={settings.open} pane={settings.pane} isAdmin={admin}
          onPane={(pane) => setSettings({ open: true, pane })} onClose={() => setSettings((s) => ({ ...s, open: false }))} />
      )}
    </>
  )
}
