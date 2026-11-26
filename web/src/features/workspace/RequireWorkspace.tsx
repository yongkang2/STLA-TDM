import type { ReactNode } from 'react'
import { Navigate } from 'react-router'
import { StatusScreen } from '../account/StatusScreen.tsx'
import { useWorkspace } from './useWorkspace.ts'

// Sends the user to shared-folder setup until a folder has been connected.
export function RequireWorkspace({ children }: { children: ReactNode }) {
  const { state, retry } = useWorkspace()

  if (state.status !== 'ready') {
    return <StatusScreen state={state} retry={retry} />
  }
  if (!state.workspace.configured) {
    return <Navigate to="/setup" replace />
  }
  return children
}
