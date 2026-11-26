import { Navigate, Route, Routes } from 'react-router'
import { AuthProvider } from '../features/account/AuthProvider.tsx'
import { LoginPage } from '../features/account/LoginPage.tsx'
import { RequireAuth } from '../features/account/RequireAuth.tsx'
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
              <AppShell />
            </RequireAuth>
          }
        >
          <Route index element={<Navigate to="/experiments" replace />} />
          <Route path="experiments" element={<ScopePlaceholder titleKey="nav.ledger" />} />
          <Route path="resources" element={<ScopePlaceholder titleKey="nav.resources" />} />
          <Route path="*" element={<ScopePlaceholder titleKey="page.notFound" />} />
        </Route>
      </Routes>
    </AuthProvider>
  )
}
