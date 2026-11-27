import { useState } from 'react'
import { NavLink, Outlet } from 'react-router'
import wordmark from '../assets/stellantis-wordmark-light.png'
import { LanguageToggle } from '../i18n/LanguageToggle.tsx'
import type { MessageKey } from '../i18n/messages.ts'
import { useI18n } from '../i18n/useI18n.ts'
import { useAuth } from '../features/account/useAuth.ts'
import { CatalogSidebar } from '../features/catalog/CatalogSidebar.tsx'
import { useTeam } from '../features/team/useTeam.ts'
import { SharedStatus } from '../features/workspace/SharedStatus.tsx'
import { BrandScene } from './BrandScene.tsx'
import { ServiceVersion } from './ServiceVersion.tsx'

const navItems: { to: string; label: MessageKey }[] = [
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

  return (
    <>
      <BrandScene />
      <header className="topbar">
        <button
          type="button"
          className="ghost icon sidebar-toggle"
          aria-controls="sidebar"
          aria-expanded={!sidebarHidden}
          aria-label={sidebarHidden ? t('nav.showSidebar') : t('nav.hideSidebar')}
          onClick={() => setSidebarHidden((hidden) => !hidden)}
        >
          <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8">
            <rect x="3.5" y="4.5" width="17" height="15" rx="1.5" />
            <path d="M9.5 4.5v15" />
          </svg>
        </button>
        <span className="brand-mark">
          <img src={wordmark} alt={t('brand.stellantis')} width={1199} height={848} />
        </span>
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
        <aside id="sidebar" className="sidebar">
          <nav aria-label={t('nav.label')}>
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
          <Outlet />
        </main>
      </div>
    </>
  )
}
