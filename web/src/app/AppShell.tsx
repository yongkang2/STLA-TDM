import { Action } from './Action.tsx'
import { ErrorBoundary } from './ErrorBoundary.tsx'
import { MenuIcon } from './ContextMenu.tsx'
import { Material } from './Material.tsx'
import { StatusAlert as Alert } from './StatusAlert.tsx'
import { lazy, Suspense, useEffect, useLayoutEffect, useRef, useState, type CSSProperties } from 'react'
import { Link, NavLink, Outlet, useLocation, useMatch } from 'react-router'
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
import type { SettingsPane } from '../features/settings/SettingsDialog.tsx'
import { useWorkspace } from '../features/workspace/useWorkspace.ts'

const SettingsDialog = lazy(() => import('../features/settings/SettingsDialog.tsx').then((m) => ({ default: m.SettingsDialog })))
import { LayerDrawer } from './Layers.tsx'
import { NavigationPill } from './NavigationPill.tsx'
import { notifyInBackground } from './notify.ts'
import { SidebarResize } from './SidebarResize.tsx'
import { LoadingSkeleton } from './LoadingSkeleton.tsx'
import { revealSection } from './motion.ts'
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
  const [settings, setSettings] = useState<{ open: boolean; pane: SettingsPane }>()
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
    const previous = lastPage.current
    if (previous === pageKey) return
    lastPage.current = pageKey
    const direction = previous === '/projects' && pageKey.startsWith('project:')
      ? 'forward'
      : previous.startsWith('project:') && pageKey === '/projects'
        ? 'backward'
        : 'peer'
    const animation = revealSection(page.current, direction)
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
  const logo = (
    <span className="brand-mark" role="img" aria-label={t('brand.stellantis')} aria-hidden={rail || undefined}>
      <span className="brand-glyph" style={{ '--wordmark': `url(${wordmark})` } as CSSProperties} />
    </span>
  )
  const navigation = (
    <>
      <div className="sidebar-brand">
        {canCollapse ? (
          <Action intent="icon" size="small" className="sidebar-toggle"
            aria-label={t(rail ? 'nav.expandSidebar' : 'nav.collapseSidebar')}
            aria-expanded={!rail} aria-controls="sidebar-navigation"
            onClick={() => setSidebarCollapsed(!collapsed)}
          >
            {logo}
            <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor"
              strokeWidth="1.65" strokeLinecap="round" strokeLinejoin="round">
              <path d="m6 6 6 6-6 6m7-12 6 6-6 6" />
            </svg>
          </Action>
        ) : logo}
      </div>
      <div className="workspace-navigation" id="sidebar-navigation">
        <NavigationPill />
        <nav aria-label={t('nav.label')} className="primary-nav">
          <NavLink to="/overview" className="nav-item" onClick={() => setNavOpen(false)} aria-label={t('nav.overview')}>
            <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.65" strokeLinecap="round" strokeLinejoin="round">
              <path d="M3 10 12 3l9 7v9a2 2 0 0 1-2 2h-4v-7H9v7H5a2 2 0 0 1-2-2Z" />
            </svg>
            <span className="navigation-label">{t('nav.overview')}</span>
          </NavLink>
        </nav>
        {approved && state.status === 'authenticated' && (
          <CatalogSidebar key={state.account.id} accountId={state.account.id} currentProject={projectId} rail={rail} onNavigate={() => setNavOpen(false)} />
        )}
        {approved && (
          <>
            <hr className="nav-divider" />
            <div className="feature-nav">
              <NavLink to="/board" className="nav-item" onClick={() => setNavOpen(false)} aria-label={t('nav.board')}>
                <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.65" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M4 5a2 2 0 0 1 2-2h12a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2ZM9 3v18M15 3v18M9 11h6" />
                </svg>
                <span className="navigation-label">{t('nav.board')}</span>
              </NavLink>
              <NavLink to="/reports" className="nav-item" onClick={() => setNavOpen(false)} aria-label={t('nav.reports')}>
                <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.65" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M6 2.8h8L20 9v10a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2ZM14 3v6h6M8 13h8m-8 4h6" />
                </svg>
                <span className="navigation-label">{t('nav.reports')}</span>
              </NavLink>
            </div>
          </>
        )}
        <div className="nav-spacer" aria-hidden="true" />
        {administrator && <NavLink to="/team" className="nav-item team-nav" aria-label={t('nav.team')}
          aria-disabled={!admin} title={admin ? t('nav.team') : t('menu.offlineReason')}
          onClick={event => { if (!admin) event.preventDefault(); else setNavOpen(false) }}>
          <MenuIcon action="team" />
          <span className="navigation-label">{t('nav.team')}</span>
        </NavLink>}
      </div>
      <div className="account-row">
          <div className="account-trigger" role="group" tabIndex={0} aria-label={t('settings.pane.account')}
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
          </div>
        <Action intent="icon" className="icon account-gear" aria-label={t('account.settings')} aria-haspopup="dialog"
          onClick={() => openSettings('account')}>{gearIcon}</Action>
      </div>
    </>
  )
  return (
    <>
      <div className="prototype-workspace" data-rail={rail || undefined} data-resizing={resizing || undefined}
        style={{ '--workspace-nav-width': `${narrow ? 0 : rail ? 64 : sidebarWidth}px` } as CSSProperties}>
        <div className="workspace-ambient" aria-hidden="true">
          <div className="workspace-ambient-dark" />
        </div>
        {!narrow && (
          <>
            <div className="workspace-ambient workspace-ambient-sidebar" data-glisse-backdrop="" aria-hidden="true">
              <div className="workspace-ambient-dark" />
            </div>
            <aside id="sidebar" className="sidebar glass-surface">
              <Material surface="sidebar" />
              {navigation}
              {!rail && <SidebarResize width={sidebarWidth} onResize={setSidebarWidth} onDrag={setResizing} />}
            </aside>
          </>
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
              <span key={pageKey} className="crumb-destination" tabIndex={project ? 0 : undefined}>{project?.name ?? t(pathname === '/projects' ? 'nav.projects' : pathname === '/team' ? 'nav.team' : pathname === '/board' ? 'nav.board' : pathname === '/reports' ? 'nav.reports' : pathname === '/recycle-bin' ? 'nav.recycleBin' : 'nav.overview')}</span>
            </nav>
            <div className="header-right">
              <ToolbarDate />
              <LanguageToggle />
            </div>
          </header>
          <main>
            <div className="page">
              {signOutError && <Alert type="error" role="alert" title={t(signOutError)} closable onClose={() => setSignOutError(undefined)} />}
              {workspace.status === 'ready' && ['disconnected', 'readOnly'].includes(workspace.workspace.state) && (
                <Alert role="status" type="warning" showIcon title={<>{t('workspace.unreachable')} <Action intent="inline" className="link-button" onClick={() => openSettings('shared')}>{t('shared.drive')}</Action></>} />
              )}
              <div ref={page}>
                <ErrorBoundary resetKey={pathname}>
                  <Suspense fallback={<LoadingSkeleton />}><Outlet /></Suspense>
                </ErrorBoundary>
              </div>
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
      {approved && settings && (
        <Suspense fallback={null}>
          <SettingsDialog open={settings.open} initialPane={settings.pane} isAdmin={admin}
            onClose={() => setSettings((s) => s && { ...s, open: false })}
            afterClose={() => setSettings((s) => s?.open ? s : undefined)} />
        </Suspense>
      )}
    </>
  )
}
