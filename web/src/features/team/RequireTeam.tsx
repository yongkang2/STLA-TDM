import type { ReactNode } from 'react'
import { Navigate } from 'react-router'
import { StatusScreen } from '../account/StatusScreen.tsx'
import { useTeam } from './useTeam.ts'

// Team data is for approved computers; everyone else is sent to the join page.
export function RequireTeam({ children, admin = false }: { children: ReactNode; admin?: boolean }) {
  const { state, retry } = useTeam()

  if (state.status !== 'ready') {
    return <StatusScreen state={state} retry={retry} />
  }
  const { team } = state
  if (team.state === 'noWorkspace') return <Navigate to="/setup" replace />
  if (team.state !== 'approved') return <Navigate to="/join" replace />
  if (admin && team.role !== 'admin') return <Navigate to="/experiments" replace />
  return children
}
