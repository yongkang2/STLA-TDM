import { Navigate, Route, Routes } from 'react-router'
import { AppShell } from './AppShell.tsx'
import { ScopePlaceholder } from './ScopePlaceholder.tsx'

export function App() {
  return (
    <Routes>
      <Route element={<AppShell />}>
        <Route index element={<Navigate to="/experiments" replace />} />
        <Route path="experiments" element={<ScopePlaceholder title="试验台账" />} />
        <Route path="resources" element={<ScopePlaceholder title="车型资源库" />} />
        <Route path="*" element={<ScopePlaceholder title="页面不存在" />} />
      </Route>
    </Routes>
  )
}
