import { apiFetch } from './client.ts'

export type ActivityKind = 'registered' | 'uploaded' | 'edited' | 'validity'

export interface ActivityItem {
  id: string
  kind: ActivityKind
  at: string
  projectId: string
  projectName: string
  actorId: string
  actorName: string
  recordId: string | null
  recordName: string | null
  vin: string | null
  validity: 'pending' | 'valid' | 'invalid' | null
  fields: string[]
  uploadItemId: string | null
  uploadName: string | null
  parentKind: 'experiment' | 'folder' | null
  folderId: string | null
  folderName: string | null
}

export interface OverviewActivity {
  items: ActivityItem[]
  stale: boolean
}

// The window is a half-open range of instants; the caller turns local calendar days into instants.
export function getActivity(from: Date, to: Date, projectId: string | undefined, signal?: AbortSignal): Promise<OverviewActivity> {
  const query = new URLSearchParams({ from: from.toISOString(), to: to.toISOString() })
  if (projectId) query.set('projectId', projectId)
  return apiFetch<OverviewActivity>(`/api/overview/activity?${query}`, { signal })
}

// Where an activity item leads: the record, the record's originals, or the project folder that received the upload.
export function activityHref(item: ActivityItem): string {
  const project = encodeURIComponent(item.projectId)
  if (item.recordId) return `/experiments/${project}?test=${encodeURIComponent(item.recordId)}`
  if (item.kind === 'uploaded') {
    if (item.parentKind === 'folder' && item.folderId) return `/resources/${project}/${encodeURIComponent(item.folderId)}`
    return `/resources/${project}/records${item.recordId ? `?record=${encodeURIComponent(item.recordId)}` : ''}`
  }
  return `/experiments/${project}${item.recordId ? `?test=${encodeURIComponent(item.recordId)}` : ''}`
}
