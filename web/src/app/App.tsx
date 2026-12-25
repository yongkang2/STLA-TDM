import { Navigate, Route, Routes } from 'react-router'
import { lazy, Suspense } from 'react'
import { ErrorBoundary } from './ErrorBoundary.tsx'
import { StartupScreen } from './StartupScreen.tsx'
import { useLifecycleStream } from './useLifecycleStream.ts'
import { AuthProvider } from '../features/account/AuthProvider.tsx'
import { LoginPage } from '../features/account/LoginPage.tsx'
import { RequireAuth } from '../features/account/RequireAuth.tsx'
import { CatalogProvider } from '../features/catalog/CatalogProvider.tsx'
import { ProjectsPage } from '../features/catalog/ProjectsPage.tsx'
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
const PlannedFeaturePage = lazy(() => import('../features/workspace/PlannedFeaturePage.tsx').then((module) => ({ default: module.PlannedFeaturePage })))
const TeamPage = lazy(() => import('../features/team/TeamPage.tsx').then((module) => ({ default: module.TeamPage })))
const AppShell = lazy(() => import('./AppShell.tsx').then((module) => ({ default: module.AppShell })))

export function App() {
  useLifecycleStream()
  return (
    <ErrorBoundary fullScreen>
      <AuthProvider>
        <Suspense fallback={<StartupScreen stage="preparing" />}>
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
                <OverviewPage />
              </RequireTeam>
            }
          />
          <Route
            path="board"
            element={
              <RequireTeam>
                <PlannedFeaturePage feature="board" />
              </RequireTeam>
            }
          />
          <Route
            path="reports"
            element={
              <RequireTeam>
                <PlannedFeaturePage feature="reports" />
              </RequireTeam>
            }
          />
          <Route path="setup" element={<SetupPage />} />
          <Route path="join" element={<JoinPage />} />
          <Route path="recycle-bin" element={<RequireTeam admin><RecycleBinPage /></RequireTeam>} />
          <Route
            path="team"
            element={
              <RequireTeam admin>
                <TeamPage />
              </RequireTeam>
            }
          />
          <Route
            path="projects"
            element={
              <RequireTeam>
                <ProjectsPage />
              </RequireTeam>
            }
          />
          <Route
            path="experiments/:projectId?/:itemId?/:testId?"
            element={
              <RequireTeam>
                <ScopePage section="experiments" />
              </RequireTeam>
            }
          />
          <Route
            path="experiments/:projectId/import"
            element={
              <RequireTeam>
                <ScopePage section="experiments" />
              </RequireTeam>
            }
          />
          <Route
            path="experiments/:projectId/:itemId/:testId/import"
            element={
              <RequireTeam>
                <ScopePage section="experiments" />
              </RequireTeam>
            }
          />
          <Route
            path="resources/:projectId?/:itemId?"
            element={
              <RequireTeam>
                <ScopePage section="resources" />
              </RequireTeam>
            }
          />
          <Route
            path="search/:projectId"
            element={
              <RequireTeam>
                <ScopePage section="search" />
              </RequireTeam>
            }
          />
          <Route path="*" element={<NotFoundPage />} />
        </Route>
        </Routes>
        </Suspense>
      </AuthProvider>
    </ErrorBoundary>
  )
}
