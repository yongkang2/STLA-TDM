import { apiFetch, newOperationId, postJson } from './client.ts'

export type UploadKind = 'file' | 'directory'

export interface UploadItem {
  itemId: string
  kind: UploadKind
  rootName: string
  byteSize: number
  entryCount: number
  comment: string | null
  uploadedBy: string
  uploadedByName: string
  uploadedAt: string
  withdrawn: boolean
  withdrawnByName: string | null
  withdrawnAt: string | null
  state: 'staging' | 'ready' | 'published' | 'failed'
  errorCode: string | null
  withdrawalPending: boolean
}

export interface UploadEntry {
  path: string
  entryKind: UploadKind
  size: number
  sha256: string | null
}

export interface ExpectedEntry {
  path: string
  kind: UploadKind
  size: number
}

export const listUploads = (projectId: string, experimentId: string, signal?: AbortSignal) =>
  apiFetch<UploadItem[]>(`/api/projects/${projectId}/experiments/${experimentId}/uploads`, { signal })

export const beginUpload = (projectId: string, experimentId: string, itemId: string, name: string, kind: UploadKind, comment: string | null) =>
  postJson<{ itemId: string }>('/api/uploads', { projectId, experimentId, itemId, name, kind, comment })

// The browser streams the file from disk; a file upload has no relative path.
export const putUploadFile = (itemId: string, path: string, file: Blob) =>
  apiFetch<unknown>(`/api/uploads/${itemId}/files${path ? `?path=${encodeURIComponent(path)}` : ''}`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/octet-stream' },
    body: file,
  })

export const putUploadDirectory = (itemId: string, path: string) => postJson<unknown>(`/api/uploads/${itemId}/directories`, { path })

export const completeUpload = (itemId: string, entries: ExpectedEntry[]) => postJson<UploadItem>(`/api/uploads/${itemId}/complete`, { entries })

// Also tells whether the item is still downloadable: the server rechecks the latest published state.
export const listUploadEntries = (projectId: string, itemId: string) => apiFetch<UploadEntry[]>(`/api/projects/${projectId}/uploads/${itemId}/entries`)

export const withdrawUpload = (projectId: string, itemId: string) =>
  postJson<UploadItem>(`/api/projects/${projectId}/uploads/${itemId}/withdraw`, { opId: newOperationId() })

export const downloadUrl = (projectId: string, itemId: string, path?: string) =>
  `/api/projects/${projectId}/uploads/${itemId}/download${path ? `?path=${encodeURIComponent(path)}` : ''}`
