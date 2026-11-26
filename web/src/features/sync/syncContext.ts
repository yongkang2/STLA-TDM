import { createContext } from 'react'
import type { SyncStatus } from '../../api/sync.ts'

export interface SyncValue {
  // Undefined until the first answer; a failed background refresh keeps the last known status.
  status: SyncStatus | undefined
  syncNow: () => Promise<void>
}

export const SyncContext = createContext<SyncValue | undefined>(undefined)
