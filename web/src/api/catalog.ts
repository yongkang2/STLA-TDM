import { apiFetch, newOperationId, postJson } from './client.ts'

export interface NodeView {
  id: string
  parentId: string | null
  name: string
  directoryName: string
  archived: boolean
  version: number
}

export interface TestDefinition {
  id: string
  categoryId: string
  name: string
  pendingOnly?: boolean
}

export interface ProjectView {
  id: string
  name: string
  directoryName: string
  archived: boolean
  version: number
  categories: NodeView[]
  folders: NodeView[]
  tests?: TestDefinition[]
}

export interface Catalog {
  projects: ProjectView[]
  stale: boolean
}

export type NodeKind = 'project' | 'category' | 'folder'

export const getCatalog = (signal?: AbortSignal) => apiFetch<Catalog>('/api/catalog', { signal })

export const createProject = (name: string) => postJson<ProjectView>('/api/projects', { opId: newOperationId(), name })

export const createCategory = (projectId: string, name: string, parentId?: string) =>
  postJson<NodeView>(`/api/projects/${projectId}/categories`, { opId: newOperationId(), name, parentId })

export const createTest = (projectId: string, categoryId: string, name: string) =>
  postJson<TestDefinition>(`/api/projects/${projectId}/tests`, { opId: newOperationId(), parentId: categoryId, name })

export const createFolder = (projectId: string, name: string, parentId?: string) =>
  postJson<NodeView>(`/api/projects/${projectId}/resource-folders`, { opId: newOperationId(), name, parentId })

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

export function testPath(projectId: string, categoryId?: string, testId?: string) {
  return ['/experiments', projectId, categoryId, testId].filter(Boolean).join('/')
}

export function categoryTrail(categories: NodeView[], id: string): NodeView[] {
  const trail: NodeView[] = []
  for (let node = categories.find((item) => item.id === id); node; node = categories.find((item) => item.id === node?.parentId))
    trail.unshift(node)
  return trail
}
