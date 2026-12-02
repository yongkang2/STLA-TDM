import { ConfigProvider } from 'antd'
import gsap from 'gsap'
import { useLayoutEffect, useRef, useState, type CSSProperties } from 'react'
import { NavLink, Outlet, useLocation } from 'react-router'
import wordmark from '../assets/stellantis-wordmark-light.png'
import { LanguageToggle } from '../i18n/LanguageToggle.tsx'
import type { MessageKey } from '../i18n/messages.ts'
import { useI18n } from '../i18n/useI18n.ts'
import { useAuth } from '../features/account/useAuth.ts'
import { CatalogSidebar } from '../features/catalog/CatalogSidebar.tsx'
import { ProjectSearchBar } from '../features/search/ProjectSearchBar.tsx'
import { useTeam } from '../features/team/useTeam.ts'
import { SharedStatus } from '../features/workspace/SharedStatus.tsx'
import { enterContent, motion, reducedMotion } from './motion.ts'
import { ServiceVersion } from './ServiceVersion.tsx'
import { lightAntdTheme } from './theme.ts'

const navItems: { to: string; label: MessageKey }[] = [
  { to: '/overview', label: 'nav.overview' },
  { to: '/experiments', label: 'nav.ledger' },
  { to: '/resources', label: 'nav.resources' },
]

export function AppShell() {
  const { t } = useI18n()
  const { state, signOut } = useAuth()
  const { state: team } = useTeam()
  const items = team.status === 'ready' && team.team.state === 'approved' && team.team.role === 'admin' && !team.team.offline
    ? [...navItems, { to: '/team', label: 'nav.team' as MessageKey }]
    : navItems
  const [sidebarHidden, setSidebarHidden] = useState(false)
  const [narrowNavOpen, setNarrowNavOpen] = useState(false)
  const { pathname } = useLocation()
  const projectId = /^\/(?:experiments|resources|search)\/([^/]+)/.exec(pathname)?.[1]
  const nav = useRef<HTMLElement>(null)
  const indicator = useRef<HTMLSpanElement>(null)
  const sidebar = useRef<HTMLElement>(null)
  const page = useRef<HTMLDivElement>(null)
  const sidebarShown = useRef(!sidebarHidden)

  // The selection highlight slides between navigation items instead of jumping.
  useLayoutEffect(() => {
    const mark = indicator.current
    const active = nav.current?.querySelector<HTMLElement>('[aria-current="page"]')
    if (!mark) return
    gsap.killTweensOf(mark)
    if (!active) {
      gsap.set(mark, { opacity: 0 })
      return
    }
    const place = { y: active.offsetTop, height: active.offsetHeight }
    if (reducedMotion() || gsap.getProperty(mark, 'opacity') === 0) gsap.set(mark, { ...place, opacity: 1 })
    else gsap.to(mark, { y: place.y, duration: motion.enter, ease: motion.ease, onStart: () => void gsap.set(mark, { height: place.height }) })
  }, [pathname, items.length, sidebarHidden])

  useLayoutEffect(() => enterContent(page.current), [pathname])

  // Portaled overlays sit outside the shell, so the light surfaces are switched on at the document root.
  useLayoutEffect(() => {
    document.documentElement.classList.add('shell-light')
    return () => document.documentElement.classList.remove('shell-light')
  }, [])

  // Showing the sidebar again slides it back in; hiding it slides it out before the ledger takes the width.
  useLayoutEffect(() => {
    if (sidebarHidden || sidebarShown.current) return
    sidebarShown.current = true
    if (sidebar.current && !reducedMotion())
      gsap.fromTo(sidebar.current, { x: -16, opacity: 0 }, { x: 0, opacity: 1, duration: motion.enter, ease: motion.ease, clearProps: 'transform,opacity' })
  }, [sidebarHidden])

  const toggleSidebar = () => {
    const panel = sidebar.current
    if (sidebarHidden) {
      setSidebarHidden(false)
      return
    }
    sidebarShown.current = false
    if (!panel || reducedMotion()) {
      setSidebarHidden(true)
      return
    }
    gsap.to(panel, {
      x: -16,
      opacity: 0,
      duration: motion.exit,
      ease: motion.ease,
      onComplete: () => {
        gsap.set(panel, { clearProps: 'transform,opacity' })
        setSidebarHidden(true)
      },
    })
  }

  return (
    <ConfigProvider theme={lightAntdTheme}>
      <header className="topbar">
        <button
          type="button"
          className="ghost icon sidebar-toggle"
          aria-controls="sidebar"
          aria-expanded={!sidebarHidden}
          aria-label={sidebarHidden ? t('nav.showSidebar') : t('nav.hideSidebar')}
          onClick={toggleSidebar}
        >
          <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8">
            <rect x="3.5" y="4.5" width="17" height="15" rx="1.5" />
            <path d="M9.5 4.5v15" />
          </svg>
        </button>
        <span className="app-name">{t('app.title')}</span>
        <div className="header-right">
          <SharedStatus />
          <LanguageToggle />
          {state.status === 'authenticated' && (
            <>
              <span className="account">{state.account.displayName}</span>
              <button type="button" className="link-button" onClick={() => void signOut().catch(() => undefined)}>
                {t('auth.signOut')}
              </button>
            </>
          )}
        </div>
      </header>
      <div className={`workspace${sidebarHidden ? ' nav-collapsed' : ''}${narrowNavOpen ? ' narrow-nav-open' : ''}`}>
        <aside id="sidebar" className="sidebar" ref={sidebar}>
          <span className="brand-mark" role="img" aria-label={t('brand.stellantis')}>
            <span className="brand-glyph" style={{ '--wordmark': `url(${wordmark})` } as CSSProperties} />
          </span>
          <nav aria-label={t('nav.label')} className="primary-nav" ref={nav}>
            <span className="nav-indicator" ref={indicator} aria-hidden="true" />
            {items.map((item) => (
              <NavLink key={item.to} to={item.to} className="nav-item" onClick={() => setNarrowNavOpen(false)}>
                {t(item.label)}
              </NavLink>
            ))}
          </nav>
          {team.status === 'ready' && team.team.state === 'approved' && <CatalogSidebar key={state.status === 'authenticated' ? state.account.id : 'anonymous'} />}
          <ServiceVersion />
        </aside>
        <main>
          <button
            type="button"
            className="link-button nav-toggle"
            aria-controls="sidebar"
            aria-expanded={narrowNavOpen}
            onClick={() => setNarrowNavOpen((open) => !open)}
          >
            {t('nav.vehicleAndCategory')}
          </button>
          <div className="page" ref={page}>
            {projectId && team.status === 'ready' && team.team.state === 'approved' && <ProjectSearchBar projectId={projectId} />}
            <Outlet />
          </div>
        </main>
      </div>
    </ConfigProvider>
  )
}
