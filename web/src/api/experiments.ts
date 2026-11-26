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
  executorName: string
  registeredBy: string
  registeredByName: string
  createdAt: string
  updatedAt: string
  validity: Validity
  version: number
  syncState: SyncState
  syncError: string | null
}

export interface ExperimentList {
  items: Experiment[]
  stale: boolean
}

export const listExperiments = (projectId: string, categoryId: string, signal?: AbortSignal) =>
  apiFetch<ExperimentList>(`/api/projects/${projectId}/experiments?categoryId=${categoryId}`, { signal })

export const registerExperiment = (projectId: string, categoryId: string, fields: ExperimentFields) =>
  postJson<Experiment>(`/api/projects/${projectId}/experiments`, { opId: newOperationId(), categoryId, fields })

export const updateExperiment = (projectId: string, id: string, baseVersion: number, fields: ExperimentFields) =>
  apiFetch<Experiment>(`/api/projects/${projectId}/experiments/${id}`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ opId: newOperationId(), baseVersion, fields }),
  })

export const setValidity = (projectId: string, id: string, baseVersion: number, validity: Validity) =>
  postJson<Experiment>(`/api/projects/${projectId}/experiments/${id}/validity`, { opId: newOperationId(), baseVersion, validity })
