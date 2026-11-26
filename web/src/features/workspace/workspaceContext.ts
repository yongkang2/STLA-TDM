import { createContext } from 'react'
import type { Workspace } from '../../api/workspace.ts'

export type WorkspaceState =
  | { status: 'loading' }
  | { status: 'ready'; workspace: Workspace }
  | { status: 'error'; error: unknown }

export interface WorkspaceValue {
  state: WorkspaceState
  checkNow: () => Promise<void>
  connect: (sharedPath: string) => Promise<void>
  retry: () => void
}

export const WorkspaceContext = createContext<WorkspaceValue | undefined>(undefined)
