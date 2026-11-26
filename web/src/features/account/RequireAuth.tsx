import type { ReactNode } from 'react'
import { Navigate, useLocation } from 'react-router'
import { StatusScreen } from './StatusScreen.tsx'
import { useAuth } from './useAuth.ts'

export function RequireAuth({ children }: { children: ReactNode }) {
  const { state, retry } = useAuth()
  const location = useLocation()

  if (state.status === 'loading' || state.status === 'error') {
    return <StatusScreen state={state} retry={retry} />
  }
  if (state.status === 'anonymous') {
    return <Navigate to="/login" replace state={{ from: location.pathname + location.search }} />
  }
  return children
}
