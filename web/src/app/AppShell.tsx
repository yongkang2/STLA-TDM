import { useState } from 'react'
import { NavLink, Outlet } from 'react-router'
import wordmark from '../assets/stellantis-wordmark-light.png'
import { BrandScene } from './BrandScene.tsx'
import { ServiceVersion } from './ServiceVersion.tsx'

const navItems = [
  { to: '/experiments', label: '试验台账' },
  { to: '/resources', label: '车型资源库' },
]

export function AppShell() {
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
          aria-label={sidebarHidden ? '显示侧栏' : '隐藏侧栏'}
          onClick={() => setSidebarHidden((hidden) => !hidden)}
        >
          <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8">
            <rect x="3.5" y="4.5" width="17" height="15" rx="1.5" />
            <path d="M9.5 4.5v15" />
          </svg>
        </button>
        <span className="brand-mark">
          <img src={wordmark} alt="Stellantis" width={1199} height={848} />
        </span>
        <span className="app-name">STLA-TDM</span>
      </header>
      <div className={`workspace${sidebarHidden ? ' nav-collapsed' : ''}${narrowNavOpen ? ' narrow-nav-open' : ''}`}>
        <aside id="sidebar" className="sidebar">
          <nav aria-label="试验与资源">
            {navItems.map((item) => (
              <NavLink key={item.to} to={item.to} className="nav-item" onClick={() => setNarrowNavOpen(false)}>
                {item.label}
              </NavLink>
            ))}
          </nav>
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
            车型与分类
          </button>
          <Outlet />
        </main>
      </div>
    </>
  )
}
