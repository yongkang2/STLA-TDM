import { Navigate, Route, Routes } from 'react-router'
import { lazy, Suspense, type ReactNode } from 'react'
import { LoadingSkeleton } from './LoadingSkeleton.tsx'
import { AuthProvider } from '../features/account/AuthProvider.tsx'
import { LoginPage } from '../features/account/LoginPage.tsx'
import { RequireAuth } from '../features/account/RequireAuth.tsx'
import { CatalogProvider } from '../features/catalog/CatalogProvider.tsx'
import { SyncProvider } from '../features/sync/SyncProvider.tsx'
import { RequireTeam } from '../features/team/RequireTeam.tsx'
import { TeamProvider } from '../features/team/TeamProvider.tsx'
import { WorkspaceProvider } from '../features/workspace/WorkspaceProvider.tsx'

const JoinPage = lazy(() => import('../features/team/JoinPage.tsx').then((module) => ({ default: module.JoinPage })))
const SetupPage = lazy(() => import('../features/workspace/SetupPage.tsx').then((module) => ({ default: module.SetupPage })))
const NotFoundPage = lazy(() => import('./NotFoundPage.tsx').then((module) => ({ default: module.NotFoundPage })))
const RecycleBinPage = lazy(() => import('../features/catalog/RecycleBinPage.tsx').then((module) => ({ default: module.RecycleBinPage })))
const ScopePage = lazy(() => import('../features/catalog/ScopePage.tsx').then((module) => ({ default: module.ScopePage })))
const OverviewPage = lazy(() => import('../features/overview/OverviewPage.tsx').then((module) => ({ default: module.OverviewPage })))
const TeamPage = lazy(() => import('../features/team/TeamPage.tsx').then((module) => ({ default: module.TeamPage })))
const AppShell = lazy(() => import('./AppShell.tsx').then((module) => ({ default: module.AppShell })))

function PageLoading({ children }: { children: ReactNode }) {
  return <Suspense fallback={<LoadingSkeleton />}>{children}</Suspense>
}

export function App() {
  return (
    <AuthProvider>
      <Suspense fallback={<LoadingSkeleton />}>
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
          <Route path="setup" element={<PageLoading><SetupPage /></PageLoading>} />
          <Route path="join" element={<PageLoading><JoinPage /></PageLoading>} />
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
          <Route path="*" element={<PageLoading><NotFoundPage /></PageLoading>} />
        </Route>
      </Routes>
      </Suspense>
    </AuthProvider>
  )
}
