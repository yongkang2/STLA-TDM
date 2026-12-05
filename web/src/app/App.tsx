import { Navigate, Route, Routes } from 'react-router'
import { AuthProvider } from '../features/account/AuthProvider.tsx'
import { LoginPage } from '../features/account/LoginPage.tsx'
import { RequireAuth } from '../features/account/RequireAuth.tsx'
import { CatalogProvider } from '../features/catalog/CatalogProvider.tsx'
import { RecycleBinPage } from '../features/catalog/RecycleBinPage.tsx'
import { ScopePage } from '../features/catalog/ScopePage.tsx'
import { OverviewPage } from '../features/overview/OverviewPage.tsx'
import { SyncProvider } from '../features/sync/SyncProvider.tsx'
import { JoinPage } from '../features/team/JoinPage.tsx'
import { RequireTeam } from '../features/team/RequireTeam.tsx'
import { TeamPage } from '../features/team/TeamPage.tsx'
import { TeamProvider } from '../features/team/TeamProvider.tsx'
import { SetupPage } from '../features/workspace/SetupPage.tsx'
import { WorkspaceProvider } from '../features/workspace/WorkspaceProvider.tsx'
import { AppShell } from './AppShell.tsx'
import { NotFoundPage } from './NotFoundPage.tsx'

export function App() {
  return (
    <AuthProvider>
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
    </AuthProvider>
  )
}
