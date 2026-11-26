import { useContext } from 'react'
import { SyncContext, type SyncValue } from './syncContext.ts'

export function useSync(): SyncValue {
  const value = useContext(SyncContext)
  if (!value) throw new Error('useSync must be used inside SyncProvider')
  return value
}
