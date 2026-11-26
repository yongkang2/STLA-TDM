import { Navigate, Route, Routes } from 'react-router'
import { AuthProvider } from '../features/account/AuthProvider.tsx'
import { LoginPage } from '../features/account/LoginPage.tsx'
import { RequireAuth } from '../features/account/RequireAuth.tsx'
import { JoinPage } from '../features/team/JoinPage.tsx'
import { RequireTeam } from '../features/team/RequireTeam.tsx'
import { TeamPage } from '../features/team/TeamPage.tsx'
import { TeamProvider } from '../features/team/TeamProvider.tsx'
import { SetupPage } from '../features/workspace/SetupPage.tsx'
import { SyncProvider } from '../features/sync/SyncProvider.tsx'
import { WorkspaceProvider } from '../features/workspace/WorkspaceProvider.tsx'
import { AppShell } from './AppShell.tsx'
import { ScopePlaceholder } from './ScopePlaceholder.tsx'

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
                  <SyncProvider>
                    <AppShell />
                  </SyncProvider>
                </TeamProvider>
              </WorkspaceProvider>
            </RequireAuth>
          }
        >
          <Route index element={<Navigate to="/experiments" replace />} />
          <Route path="setup" element={<SetupPage />} />
          <Route path="join" element={<JoinPage />} />
          <Route
            path="team"
            element={
              <RequireTeam admin>
                <TeamPage />
              </RequireTeam>
            }
          />
          <Route
            path="experiments"
            element={
              <RequireTeam>
                <ScopePlaceholder titleKey="nav.ledger" />
              </RequireTeam>
            }
          />
          <Route
            path="resources"
            element={
              <RequireTeam>
                <ScopePlaceholder titleKey="nav.resources" />
              </RequireTeam>
            }
          />
          <Route path="*" element={<ScopePlaceholder titleKey="page.notFound" />} />
        </Route>
      </Routes>
    </AuthProvider>
  )
}
