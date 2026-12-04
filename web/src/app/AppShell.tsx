import { Alert, ConfigProvider, Dropdown } from 'antd'
import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties } from 'react'
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router'
import wordmark from '../assets/stellantis-wordmark-light.png'
import { LanguageToggle } from '../i18n/LanguageToggle.tsx'
import { useI18n } from '../i18n/useI18n.ts'
import { useAuth } from '../features/account/useAuth.ts'
import { CatalogSidebar } from '../features/catalog/CatalogSidebar.tsx'
import { useCatalog } from '../features/catalog/useCatalog.ts'
import { useTeam } from '../features/team/useTeam.ts'
import { SharedStatus } from '../features/workspace/SharedStatus.tsx'
import { useWorkspace } from '../features/workspace/useWorkspace.ts'
import { LayerDrawer } from './Layers.tsx'
import { enterContent } from './motion.ts'
import { lightAntdTheme } from './theme.ts'

export function AppShell() {
  const { t } = useI18n()
  const { state, signOut } = useAuth()
  const { state: team } = useTeam()
  const { state: workspace } = useWorkspace()
  const { state: catalog } = useCatalog()
  const navigate = useNavigate()
  const { pathname } = useLocation()
  const [navOpen, setNavOpen] = useState(false)
  const [sharedOpen, setSharedOpen] = useState(false)
  const [today, setToday] = useState(() => new Date())
  const page = useRef<HTMLDivElement>(null)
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
  const projectId = /^\/(?:experiments|resources|search)\/([^/]+)/.exec(pathname)?.[1]
  const project = catalog.status === 'ready' ? catalog.catalog.projects.find((p) => p.id === projectId) : undefined
  const date = `${today.getFullYear()}.${String(today.getMonth() + 1).padStart(2, '0')}.${String(today.getDate()).padStart(2, '0')}`
  const navigation = (
    <>
      <span className="brand-mark" role="img" aria-label={t('brand.stellantis')}>
        <span className="brand-glyph" style={{ '--wordmark': `url(${wordmark})` } as CSSProperties} />
      </span>
      <nav aria-label={t('nav.label')} className="primary-nav">
        <NavLink to="/overview" className="nav-item" onClick={() => setNavOpen(false)}>
          {t('nav.overview')}
        </NavLink>
      </nav>
      {approved && <CatalogSidebar onNavigate={() => setNavOpen(false)} />}
      <div className="account-row">
        <span>{state.status === 'authenticated' ? state.account.displayName : ''}</span>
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
      <div className="prototype-workspace">
        {!narrow && (
          <aside id="sidebar" className="sidebar">
            {navigation}
          </aside>
        )}
        <div className="workspace-content">
          <header className="topbar">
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
              <span>{project?.name ?? t(pathname === '/team' ? 'nav.team' : 'nav.overview')}</span>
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
      <SharedStatus open={sharedOpen} onClose={() => setSharedOpen(false)} />
    </ConfigProvider>
  )
}
