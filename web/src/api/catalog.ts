import { apiFetch, postJson } from './client.ts'

export interface NodeView {
  id: string
  parentId: string | null
  name: string
  directoryName: string
  archived: boolean
  version: number
}

export interface ProjectView {
  id: string
  name: string
  directoryName: string
  archived: boolean
  version: number
  categories: NodeView[]
  folders: NodeView[]
}

export interface Catalog {
  projects: ProjectView[]
  stale: boolean
}

// Every change carries an operation ID, so retrying a request whose answer was lost cannot add a second item.
export function newOperationId(): string {
  const id = globalThis.crypto?.randomUUID?.() ?? `${Date.now().toString(16)}${Math.random().toString(16).slice(2)}`.padEnd(32, '0')
  return id.replaceAll('-', '').slice(0, 32)
}

export type NodeKind = 'project' | 'category' | 'folder'

export const getCatalog = (signal?: AbortSignal) => apiFetch<Catalog>('/api/catalog', { signal })

export const createProject = (name: string) => postJson<ProjectView>('/api/projects', { opId: newOperationId(), name })

export const createCategory = (projectId: string, name: string, parentId?: string) =>
  postJson<NodeView>(`/api/projects/${projectId}/categories`, { opId: newOperationId(), name, parentId })

export const createFolder = (projectId: string, name: string) =>
  postJson<NodeView>(`/api/projects/${projectId}/resource-folders`, { opId: newOperationId(), name })

export function changeNode(
  kind: NodeKind,
  projectId: string,
  id: string,
  change: { name?: string; archived?: boolean },
  baseVersion: number,
): Promise<void> {
  const url =
    kind === 'project'
      ? `/api/projects/${id}`
      : `/api/projects/${projectId}/${kind === 'category' ? 'categories' : 'resource-folders'}/${id}`
  return apiFetch<void>(url, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ opId: newOperationId(), baseVersion, ...change }),
  })
}
