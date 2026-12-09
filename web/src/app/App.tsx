import { Navigate, Route, Routes } from 'react-router'
import { lazy, Suspense, type ReactNode } from 'react'
import { Spin } from 'antd'
import { AuthProvider } from '../features/account/AuthProvider.tsx'
import { LoginPage } from '../features/account/LoginPage.tsx'
import { RequireAuth } from '../features/account/RequireAuth.tsx'
import { CatalogProvider } from '../features/catalog/CatalogProvider.tsx'
import { SyncProvider } from '../features/sync/SyncProvider.tsx'
import { JoinPage } from '../features/team/JoinPage.tsx'
import { RequireTeam } from '../features/team/RequireTeam.tsx'
import { TeamProvider } from '../features/team/TeamProvider.tsx'
import { SetupPage } from '../features/workspace/SetupPage.tsx'
import { WorkspaceProvider } from '../features/workspace/WorkspaceProvider.tsx'
import { NotFoundPage } from './NotFoundPage.tsx'
import { useI18n } from '../i18n/useI18n.ts'

const RecycleBinPage = lazy(() => import('../features/catalog/RecycleBinPage.tsx').then((module) => ({ default: module.RecycleBinPage })))
const ScopePage = lazy(() => import('../features/catalog/ScopePage.tsx').then((module) => ({ default: module.ScopePage })))
const OverviewPage = lazy(() => import('../features/overview/OverviewPage.tsx').then((module) => ({ default: module.OverviewPage })))
const TeamPage = lazy(() => import('../features/team/TeamPage.tsx').then((module) => ({ default: module.TeamPage })))
const AppShell = lazy(() => import('./AppShell.tsx').then((module) => ({ default: module.AppShell })))

function PageLoading({ children }: { children: ReactNode }) {
  const { t } = useI18n()
  return <Suspense fallback={<Spin aria-label={t('common.loading')} />}>{children}</Suspense>
}

export function App() {
  const { t } = useI18n()
  return (
    <AuthProvider>
      <Suspense fallback={<Spin aria-label={t('common.loading')} />}>
      <Routes>
        <Route path="login" element={<LoginPage />} />
        <Route
          element={
            <RequireAuth>
              <WorkspaceProvider>
                <TeamProvider>
                  <CatalogProvider>
                    <SyncProvider>
                      <AppShell />
                    </SyncProvider>
                  </CatalogProvider>
                </TeamProvider>
              </WorkspaceProvider>
            </RequireAuth>
          }
        >
          <Route index element={<Navigate to="/overview" replace />} />
          <Route
            path="overview"
            element={
              <RequireTeam>
                <PageLoading><OverviewPage /></PageLoading>
              </RequireTeam>
            }
          />
          <Route path="setup" element={<SetupPage />} />
          <Route path="join" element={<JoinPage />} />
          <Route path="recycle-bin" element={<RequireTeam admin><PageLoading><RecycleBinPage /></PageLoading></RequireTeam>} />
          <Route
            path="team"
            element={
              <RequireTeam admin>
                <PageLoading><TeamPage /></PageLoading>
              </RequireTeam>
            }
          />
          <Route
            path="experiments/:projectId?/:itemId?/:testId?"
            element={
              <RequireTeam>
                <PageLoading><ScopePage section="experiments" /></PageLoading>
              </RequireTeam>
            }
          />
          <Route
            path="experiments/:projectId/import"
            element={
              <RequireTeam>
                <PageLoading><ScopePage section="experiments" /></PageLoading>
              </RequireTeam>
            }
          />
          <Route
            path="experiments/:projectId/:itemId/:testId/import"
            element={
              <RequireTeam>
                <PageLoading><ScopePage section="experiments" /></PageLoading>
              </RequireTeam>
            }
          />
          <Route
            path="resources/:projectId?/:itemId?"
            element={
              <RequireTeam>
                <PageLoading><ScopePage section="resources" /></PageLoading>
              </RequireTeam>
            }
          />
          <Route
            path="search/:projectId"
            element={
              <RequireTeam>
                <PageLoading><ScopePage section="search" /></PageLoading>
              </RequireTeam>
            }
          />
          <Route path="*" element={<NotFoundPage />} />
        </Route>
      </Routes>
      </Suspense>
    </AuthProvider>
  )
}
