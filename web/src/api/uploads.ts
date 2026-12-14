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
  folderId?: string | null
  recordId?: string | null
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

// An upload belongs to a test or to a resource folder of the vehicle model.
export interface UploadScope {
  kind: 'experiment' | 'folder'
  id: string
}

export interface ResourceHit {
  item: UploadItem
  folderId: string
  folderName: string
  matches: string[]
}

export interface RecordOriginal {
  item: UploadItem
  recordId: string
  vin: string
  testName: string
  testDate: string
}

export const listRecordOriginals = (projectId: string, recordId?: string, signal?: AbortSignal) =>
  apiFetch<RecordOriginal[]>(`/api/projects/${projectId}/record-files${recordId ? `?recordId=${encodeURIComponent(recordId)}` : ''}`, { signal })

export const listUploads = (projectId: string, scope: UploadScope, signal?: AbortSignal) =>
  apiFetch<UploadItem[]>(`/api/projects/${projectId}/${scope.kind === 'experiment' ? 'experiments' : 'resource-folders'}/${scope.id}/uploads`, { signal })

export const searchResources = (projectId: string, q: string, folderId?: string, signal?: AbortSignal) =>
  apiFetch<ResourceHit[]>(`/api/projects/${projectId}/resources/search?q=${encodeURIComponent(q)}${folderId ? `&folderId=${folderId}` : ''}`, { signal })

export const beginUpload = (projectId: string, scope: UploadScope, itemId: string, name: string, kind: UploadKind, comment: string | null,
  source: (ExpectedEntry & { lastModified?: number })[]) =>
  postJson<{ itemId: string; missingDirectories: string[] }>('/api/uploads', {
    projectId,
    ...(scope.kind === 'experiment' ? { experimentId: scope.id } : { folderId: scope.id }),
    itemId,
    name,
    kind,
    comment,
    source,
  })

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

export const moveUpload = (projectId: string, itemId: string, folderId: string) =>
  postJson<void>(`/api/projects/${projectId}/uploads/${itemId}/move`, { opId: newOperationId(), folderId })

export const downloadUrl = (projectId: string, itemId: string, path?: string) =>
  `/api/projects/${projectId}/uploads/${itemId}/download${path ? `?path=${encodeURIComponent(path)}` : ''}`
