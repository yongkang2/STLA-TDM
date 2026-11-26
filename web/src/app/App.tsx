import { Navigate, Route, Routes } from 'react-router'
import { AppShell } from './AppShell.tsx'
import { ScopePlaceholder } from './ScopePlaceholder.tsx'

export function App() {
  return (
    <Routes>
      <Route element={<AppShell />}>
        <Route index element={<Navigate to="/experiments" replace />} />
        <Route path="experiments" element={<ScopePlaceholder titleKey="nav.ledger" />} />
        <Route path="resources" element={<ScopePlaceholder titleKey="nav.resources" />} />
        <Route path="*" element={<ScopePlaceholder titleKey="page.notFound" />} />
      </Route>
    </Routes>
  )
}
