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
  description?: string
  icon?: string | null
  recordCount?: number
  fileCount?: number
  updatedAt?: string | null
  testDataFolderId?: string | null
  categories: NodeView[]
  folders: NodeView[]
  tests?: TestDefinition[]
}

export interface ProjectDetails {
  description: string | null
  icon: string
}

export interface CatalogChange {
  name?: string
  archived?: boolean
  details?: ProjectDetails
}

export interface Catalog {
  projects: ProjectView[]
  stale: boolean
}

export type NodeKind = 'project' | 'category' | 'folder'

export const getCatalog = (signal?: AbortSignal) => apiFetch<Catalog>('/api/catalog', { signal })

export const createProject = (name: string, details: ProjectDetails, opId = newOperationId()) =>
  postJson<ProjectView>('/api/projects', { opId, name, ...details })

export const createCategory = (projectId: string, name: string, parentId?: string) =>
  postJson<NodeView>(`/api/projects/${projectId}/categories`, { opId: newOperationId(), name, parentId })

export const createTest = (projectId: string, categoryId: string, name: string) =>
  postJson<TestDefinition>(`/api/projects/${projectId}/tests`, { opId: newOperationId(), parentId: categoryId, name })

export const ensureTestDataFolder = (projectId: string) => postJson<NodeView>(`/api/projects/${projectId}/test-data-folder`, {})

export const createFolder = (projectId: string, name: string, parentId?: string) =>
  postJson<NodeView>(`/api/projects/${projectId}/resource-folders`, { opId: newOperationId(), name, parentId })

export function changeNode(
  kind: NodeKind,
  projectId: string,
  id: string,
  change: CatalogChange,
  baseVersion: number,
  opId = newOperationId(),
): Promise<void> {
  const url =
    kind === 'project'
      ? `/api/projects/${id}`
      : `/api/projects/${projectId}/${kind === 'category' ? 'categories' : 'resource-folders'}/${id}`
  return apiFetch<void>(url, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ opId, baseVersion, ...change }),
  })
}

export const moveFolder = (projectId: string, id: string, parentId: string | null, baseVersion: number) =>
  postJson<void>(`/api/projects/${projectId}/resource-folders/${id}/move`, { opId: newOperationId(), parentId, baseVersion })

export type OrganizationKind =
  | 'folder-created'
  | 'folder-renamed'
  | 'folder-moved'
  | 'material-added'
  | 'material-moved'
  | 'material-withdrawn'

// Locations are folder names from the project root; a record original has none and names its record.
export interface OrganizationEntry {
  seq: number
  at: string
  actorId: string
  actorName: string
  kind: OrganizationKind
  subjectId: string
  subjectName: string
  from: string[]
  to: string[]
  recordId: string | null
}

export const getOrganizationHistory = (projectId: string, signal?: AbortSignal) =>
  apiFetch<OrganizationEntry[]>(`/api/projects/${projectId}/organization-history`, { signal })

export function testPath(projectId: string, categoryId?: string, testId?: string) {
  return ['/experiments', projectId, categoryId, testId].filter(Boolean).join('/')
}

export function categoryTrail(categories: NodeView[], id: string): NodeView[] {
  const trail: NodeView[] = []
  for (let node = categories.find((item) => item.id === id); node; node = categories.find((item) => item.id === node?.parentId))
    trail.unshift(node)
  return trail
}
