import { apiFetch, newOperationId, postJson } from './client.ts'

export type Validity = 'pending' | 'valid' | 'invalid'
export type SyncState = 'synced' | 'pending' | 'blocked' | 'conflict'

export interface ExperimentFields {
  name: string
  testDate: string
  vin: string
  vehicleModel: string
  executorId: string
  batteryConfig: string | null
  comment: string | null
  dataset: string | null
  legacyUrl: string | null
}

export interface Experiment extends ExperimentFields {
  id: string
  projectId: string
  categoryId: string
  testId?: string
  executorName: string
  registeredBy: string
  registeredByName: string
  createdAt: string
  updatedAt: string
  validity: Validity
  version: number
  attachmentCount: number
  syncState: SyncState
  syncError: string | null
}

export interface ExperimentList {
  items: Experiment[]
  stale: boolean
  total: number
  page: number
  pageSize: number
}

export interface ExperimentFilters {
  text: string
  from: string
  to: string
  validity: Validity | ''
  executorId: string
  model: string
}

export const noFilters: ExperimentFilters = { text: '', from: '', to: '', validity: '', executorId: '', model: '' }

export const getBatteryOptions = (projectId: string, signal?: AbortSignal) =>
  apiFetch<string[]>(`/api/projects/${projectId}/experiments/battery-options`, { signal })

export function listExperiments(projectId: string, categoryId: string | undefined, filters: ExperimentFilters, page: number, pageSize: number, signal?: AbortSignal, testId?: string, sort?: { key: string; order: 'ascend' | 'descend' }) {
  const query = new URLSearchParams({ page: String(page), pageSize: String(pageSize) })
  if (categoryId) query.set('categoryId', categoryId)
  if (testId) query.set('testId', testId)
  if (sort) {
    query.set('sort', sort.key)
    query.set('dir', sort.order === 'descend' ? 'desc' : 'asc')
  }
  for (const [key, value] of Object.entries(filters)) if (value) query.set(key === 'text' ? 'q' : key, value)
  return apiFetch<ExperimentList>(`/api/projects/${projectId}/experiments?${query}`, { signal })
}

export const getExperiment = (projectId: string, id: string, signal?: AbortSignal) =>
  apiFetch<Experiment>(`/api/projects/${projectId}/experiments/${encodeURIComponent(id)}`, { signal })

export interface HistoryChange {
  field: string
  before: string | null
  after: string | null
}

export interface HistoryEntry {
  seq: number
  at: string
  actorId: string
  actorName: string
  kind: 'registered' | 'edited' | 'validity' | 'uploaded' | 'withdrawn'
  changes: HistoryChange[]
}

export const getExperimentHistory = (projectId: string, id: string, signal?: AbortSignal) =>
  apiFetch<HistoryEntry[]>(`/api/projects/${projectId}/experiments/${encodeURIComponent(id)}/history`, { signal })

export function ledgerExportUrl(projectId: string, categoryId: string | undefined, filters: ExperimentFilters, locale: string, testId?: string) {
  const query = new URLSearchParams({ locale })
  if (categoryId) query.set('categoryId', categoryId)
  if (testId) query.set('testId', testId)
  for (const [key, value] of Object.entries(filters)) if (value) query.set(key === 'text' ? 'q' : key, value)
  return `/api/projects/${projectId}/experiments/export?${query}`
}

export const registerExperiment = (
  projectId: string,
  fields: ExperimentFields,
  scope: { categoryId?: string; testId?: string } = {},
  opId = newOperationId(),
) => postJson<Experiment>(`/api/projects/${projectId}/experiments`, { opId, ...scope, fields })

export const updateExperiment = (projectId: string, id: string, baseVersion: number, fields: ExperimentFields) =>
  apiFetch<Experiment>(`/api/projects/${projectId}/experiments/${id}`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ opId: newOperationId(), baseVersion, fields }),
  })

export const setValidity = (projectId: string, id: string, baseVersion: number, validity: Validity) =>
  postJson<Experiment>(`/api/projects/${projectId}/experiments/${id}/validity`, { opId: newOperationId(), baseVersion, validity })

export interface ImportRowResult {
  row: number
  status: 'created' | 'invalid' | 'refused'
  id: string | null
  field: string | null
  code: string | null
}

export interface ImportResult {
  created: number
  notCreated: number
  rows: ImportRowResult[]
}

export const importExperiments = (
  projectId: string,
  categoryId: string | undefined,
  batchId: string,
  rows: { row: number; validity: Validity; evidence?: string; fields: ExperimentFields }[],
  testId?: string,
) => postJson<ImportResult>(`/api/projects/${projectId}/experiments/import`, { batchId, categoryId, rows, testId })
