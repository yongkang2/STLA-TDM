import { apiFetch } from './client.ts'
import type { Experiment } from './experiments.ts'
import type { UploadItem } from './uploads.ts'

export interface SearchPage<T> {
  items: T[]
  total: number
  page: number
  pageSize: number
}

export interface SearchFile {
  item: UploadItem
  source: 'record' | 'folder'
  recordId: string | null
  vin: string | null
  testName: string | null
  testDate: string | null
  folderId: string | null
  folderPath: string[]
  matches: string[]
}

export interface SearchResult {
  query: string
  stale: boolean
  records: SearchPage<Experiment>
  files: SearchPage<SearchFile>
}

export const searchProject = (projectId: string, q: string, recordPage: number, filePage: number, signal?: AbortSignal) =>
  apiFetch<SearchResult>(`/api/projects/${projectId}/search?${new URLSearchParams({ q, recordPage: String(recordPage), filePage: String(filePage) })}`, { signal })
