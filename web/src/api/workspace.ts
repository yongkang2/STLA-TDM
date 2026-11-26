import { apiFetch, postJson } from './client.ts'

export type SharedFolderState = 'notConfigured' | 'checking' | 'connected' | 'disconnected' | 'readOnly'

export interface Workspace {
  configured: boolean
  sharedPath: string | null
  state: SharedFolderState
  detail: string | null
  checkedAt: string | null
  lastConnectedAt: string | null
}

export function getWorkspace(signal?: AbortSignal): Promise<Workspace> {
  return apiFetch<Workspace>('/api/workspace', { signal })
}

export function checkWorkspace(): Promise<Workspace> {
  return postJson<Workspace>('/api/workspace/check')
}

export function saveWorkspace(sharedPath: string): Promise<Workspace> {
  return apiFetch<Workspace>('/api/workspace', {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ sharedPath }),
  })
}
