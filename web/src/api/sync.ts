import { apiFetch, postJson } from './client.ts'

export interface SyncStatus {
  pending: number
  blocked: number
  conflict: number
  recycledProjectBlocked?: number
  lastSuccessAt: string | null
  running: boolean
}

export const getSync = (signal?: AbortSignal) => apiFetch<SyncStatus>('/api/sync', { signal })
export const retrySync = () => postJson<SyncStatus>('/api/sync/retry')
