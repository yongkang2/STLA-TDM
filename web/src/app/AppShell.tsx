import { Alert, ConfigProvider, Dropdown } from 'antd'
import gsap from 'gsap'
import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties } from 'react'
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
import { SharedStatus } from '../features/workspace/SharedStatus.tsx'
import { useWorkspace } from '../features/workspace/useWorkspace.ts'
import { LayerDrawer } from './Layers.tsx'
import { NavigationHighlight } from './NavigationHighlight.tsx'
import { SidebarResize } from './SidebarResize.tsx'
import { enterContent, motion, reducedMotion } from './motion.ts'
import { lightAntdTheme } from './theme.ts'

export function AppShell() {
  const { t } = useI18n()
  const { state, signOut } = useAuth()
  const { state: team } = useTeam()
  const { state: workspace } = useWorkspace()
  const { state: catalog } = useCatalog()
  const navigate = useNavigate()
  const { pathname } = useLocation()
  const setup = useMatch('/setup')
  const joining = useMatch('/join')
  const [navOpen, setNavOpen] = useState(false)
  const [collapsed, setCollapsed] = useState(false)
  const [sidebarWidth, setSidebarWidth] = useState(238)
  const [resizing, setResizing] = useState(false)
  const [sharedOpen, setSharedOpen] = useState(false)
  const [signingOut, setSigningOut] = useState(false)
  const [signOutError, setSignOutError] = useState<MessageKey>()
  const [today, setToday] = useState(() => new Date())
  const page = useRef<HTMLDivElement>(null)
  const sidebar = useRef<HTMLElement>(null)
  const content = useRef<HTMLDivElement>(null)
  const beforeCollapse = useRef<{ width: number; contentLeft: number }>(null)
  const [narrow, setNarrow] = useState(() => window.matchMedia('(max-width: 1023px)').matches)
  useEffect(() => {
    const media = window.matchMedia('(max-width: 1023px)')
    const change = () => {
      setNarrow(media.matches)
      setNavOpen(false)
    }
    media.addEventListener('change', change)
    const timer = window.setInterval(() => setToday(new Date()), 60_000)
    return () => {
      media.removeEventListener('change', change)
      window.clearInterval(timer)
    }
  }, [])
  useLayoutEffect(() => enterContent(page.current), [pathname])
  useLayoutEffect(() => {
    document.documentElement.classList.add('shell-light')
    return () => document.documentElement.classList.remove('shell-light')
  }, [])
  const approved = team.status === 'ready' && team.team.state === 'approved'
  const admin = approved && team.team.role === 'admin' && !team.team.offline
  const canCollapse = !narrow && 'popover' in HTMLElement.prototype
  const rail = canCollapse && collapsed
  useLayoutEffect(() => {
    const before = beforeCollapse.current
    beforeCollapse.current = null
    const nav = sidebar.current
    const body = content.current
    if (!before || !nav || !body || reducedMotion()) return
    const animation = gsap.context(() => {
      const options = { duration: motion.enter, ease: motion.ease, clearProps: 'transform,transformOrigin' }
      gsap.fromTo(nav, { scaleX: before.width / nav.offsetWidth, transformOrigin: 'left center' }, { ...options, scaleX: 1 })
      gsap.fromTo(body, { x: before.contentLeft - body.getBoundingClientRect().left }, { ...options, x: 0 })
    })
    return () => animation.revert()
  }, [rail])

  const toggleSidebar = () => {
    if (sidebar.current && content.current && !reducedMotion()) {
      beforeCollapse.current = {
        width: sidebar.current.getBoundingClientRect().width,
        contentLeft: content.current.getBoundingClientRect().left,
      }
    }
    setCollapsed((value) => !value)
  }
  const projectId = /^\/(?:experiments|resources|search)\/([^/]+)/.exec(pathname)?.[1]
  const project = catalog.status === 'ready' ? catalog.catalog.projects.find((p) => p.id === projectId) : undefined
  const date = `${today.getFullYear()}.${String(today.getMonth() + 1).padStart(2, '0')}.${String(today.getDate()).padStart(2, '0')}`
  const sharedStatus = <SharedStatus key="shared-status" open={sharedOpen} onClose={() => setSharedOpen(false)} />

  if (setup || joining) {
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
    return (
      <ConfigProvider theme={lightAntdTheme}>
        <div className="team-entry-shell">
          <header className="team-entry-header">
            {signOutError && <p className="team-error" role="alert">{t(signOutError)}</p>}
            {approved
              ? <Link className="team-entry-link" to="/overview">{t('nav.overview')}</Link>
              : <button type="button" className="glass-button" disabled={signingOut} onClick={() => void leave()}>{t('auth.signOut')}</button>}
            <LanguageToggle glass />
          </header>
          <main className="team-entry-main"><Outlet /></main>
        </div>
        {sharedStatus}
      </ConfigProvider>
    )
  }
  const navigation = (
    <>
      <div className="sidebar-brand">
        <span className="brand-mark" role="img" aria-label={t('brand.stellantis')} aria-hidden={rail || undefined}>
          <span className="brand-glyph" style={{ '--wordmark': `url(${wordmark})` } as CSSProperties} />
        </span>
        {canCollapse && (
          <button type="button" className="glass-button sidebar-toggle"
            aria-label={t(rail ? 'nav.expandSidebar' : 'nav.collapseSidebar')}
            aria-expanded={!rail} aria-controls="sidebar-navigation"
            onClick={toggleSidebar}
          >
            <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.65">
              <rect x="3" y="5" width="18" height="14" rx="2" /><path d="M9 5v14" />
            </svg>
          </button>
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
        <span className="navigation-label">{state.status === 'authenticated' ? state.account.displayName : ''}</span>
        <Dropdown
          trigger={['click']}
          menu={{
            items: [
              ...(admin
                ? [
                    {
                      key: 'team',
                      label: t('nav.team'),
                      onClick: () => {
                        setNavOpen(false)
                        void navigate('/team')
                      },
                    },
                    {
                      key: 'recycle',
                      label: t('nav.recycleBin'),
                      onClick: () => {
                        setNavOpen(false)
                        void navigate('/recycle-bin')
                      },
                    },
                  ]
                : []),
              {
                key: 'shared',
                label: t('shared.drive'),
                onClick: () => {
                  setNavOpen(false)
                  setSharedOpen(true)
                },
              },
              { key: 'out', label: t('auth.signOut'), onClick: () => void signOut().catch(() => undefined) },
            ],
          }}
        >
          <button type="button" className="ghost icon" aria-label={t('account.settings')}>
            ⚙
          </button>
        </Dropdown>
      </div>
    </>
  )
  return (
    <ConfigProvider theme={lightAntdTheme}>
      <div className="prototype-workspace" data-rail={rail || undefined} data-resizing={resizing || undefined}
        style={{ '--workspace-nav-width': `${narrow ? 0 : rail ? 64 : sidebarWidth}px` } as CSSProperties}>
        {!narrow && (
          <aside id="sidebar" className="sidebar glass-surface" ref={sidebar}>
            {navigation}
            {!rail && <SidebarResize width={sidebarWidth} onResize={setSidebarWidth} onDrag={setResizing} />}
          </aside>
        )}
        <div className="workspace-content" ref={content}>
          <header className="topbar glass-surface">
            {narrow && (
              <button
                type="button"
                className="ghost icon"
                aria-label={t('nav.showSidebar')}
                aria-expanded={navOpen}
                aria-controls="sidebar"
                onClick={() => setNavOpen(true)}
              >
                ☰
              </button>
            )}
            <nav className="toolbar-crumb" aria-label={t('workspace.breadcrumb')}>
              <span>STLA-TDM</span>
              <span aria-hidden="true">/</span>
              <span>{project?.name ?? t(pathname === '/team' ? 'nav.team' : pathname === '/recycle-bin' ? 'nav.recycleBin' : 'nav.overview')}</span>
            </nav>
            <div className="header-right">
              <time dateTime={date.replaceAll('.', '-')}>{date}</time>
              <LanguageToggle />
            </div>
          </header>
          <main>
            <div className="page" ref={page}>
              {workspace.status === 'ready' && ['disconnected', 'readOnly'].includes(workspace.workspace.state) && (
                <Alert role="status" type="warning" showIcon title={t('workspace.unreachable')} />
              )}
              <Outlet />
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
      {sharedStatus}
    </ConfigProvider>
  )
}
