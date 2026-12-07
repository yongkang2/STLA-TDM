import { apiFetch, postJson } from './client.ts'

export interface RecycleTarget {
  projectId: string
  recordId?: string
  name: string
  version: number
}

interface RecycleEntry {
  id: string
  projectId: string
  projectName: string
  projectRecycled: boolean
  name: string
  vin: string | null
  version: number
  recycled: { at: string; actor: string }
}

export interface RecycleBin {
  projects: RecycleEntry[]
  records: RecycleEntry[]
}

export const getRecycleBin = (signal?: AbortSignal) => apiFetch<RecycleBin>('/api/recycle-bin', { signal })

export const changeRecycled = ({ projectId, recordId, version }: RecycleTarget, recycled: boolean, opId: string) =>
  postJson<void>(`/api/projects/${projectId}${recordId ? `/experiments/${recordId}` : ''}/recycle`, { opId, baseVersion: version, recycled })
