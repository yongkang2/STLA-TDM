import { createContext } from 'react'
import type { TeamStatus } from '../../api/team.ts'

export type TeamState =
  | { status: 'loading' }
  | { status: 'ready'; team: TeamStatus }
  | { status: 'error'; error: unknown }

export interface TeamValue {
  state: TeamState
  refresh: () => Promise<void>
  create: () => Promise<void>
  join: (displayName: string) => Promise<void>
  retry: () => void
}

export const TeamContext = createContext<TeamValue | undefined>(undefined)
