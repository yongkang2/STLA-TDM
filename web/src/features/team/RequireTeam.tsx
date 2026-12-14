import type { ReactNode } from 'react'
import { Navigate, useLocation } from 'react-router'
import { StatusScreen } from '../account/StatusScreen.tsx'
import { useTeam } from './useTeam.ts'

// Team data is for approved computers; everyone else is sent to the join page.
export function RequireTeam({ children, admin = false }: { children: ReactNode; admin?: boolean }) {
  const { state, retry } = useTeam()
  const { pathname, search, hash } = useLocation()

  if (state.status !== 'ready') {
    return <StatusScreen state={state} retry={retry} stage="preparing" />
  }
  const { team } = state
  const destination = { from: pathname + search + hash }
  if (team.state === 'noWorkspace') return <Navigate to="/setup" replace state={destination} />
  if (team.state !== 'approved') return <Navigate to="/join" replace state={destination} />
  if (admin && (team.role !== 'admin' || team.offline)) return <Navigate to="/experiments" replace />
  return children
}
