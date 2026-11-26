import { Navigate, Route, Routes } from 'react-router'
import { AuthProvider } from '../features/account/AuthProvider.tsx'
import { LoginPage } from '../features/account/LoginPage.tsx'
import { RequireAuth } from '../features/account/RequireAuth.tsx'
import { RequireWorkspace } from '../features/workspace/RequireWorkspace.tsx'
import { SetupPage } from '../features/workspace/SetupPage.tsx'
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
                <AppShell />
              </WorkspaceProvider>
            </RequireAuth>
          }
        >
          <Route index element={<Navigate to="/experiments" replace />} />
          <Route path="setup" element={<SetupPage />} />
          <Route
            path="experiments"
            element={
              <RequireWorkspace>
                <ScopePlaceholder titleKey="nav.ledger" />
              </RequireWorkspace>
            }
          />
          <Route
            path="resources"
            element={
              <RequireWorkspace>
                <ScopePlaceholder titleKey="nav.resources" />
              </RequireWorkspace>
            }
          />
          <Route path="*" element={<ScopePlaceholder titleKey="page.notFound" />} />
        </Route>
      </Routes>
    </AuthProvider>
  )
}
