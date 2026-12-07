import { createContext } from 'react'
import type { Catalog, NodeKind, NodeView, ProjectView, TestDefinition } from '../../api/catalog.ts'

export type CatalogState =
  | { status: 'loading' }
  | { status: 'ready'; catalog: Catalog }
  | { status: 'error'; error: unknown }

export interface CatalogValue {
  state: CatalogState
  createProject: (name: string, description?: string, opId?: string) => Promise<ProjectView>
  createCategory: (projectId: string, name: string, parentId?: string) => Promise<NodeView>
  createTest: (projectId: string, categoryId: string, name: string) => Promise<TestDefinition>
  createFolder: (projectId: string, name: string, parentId?: string) => Promise<NodeView>
  change: (kind: NodeKind, projectId: string, id: string, change: { name?: string; archived?: boolean }, baseVersion: number) => Promise<void>
  moveFolder: (projectId: string, id: string, parentId: string | null, baseVersion: number) => Promise<void>
  refresh: () => Promise<void>
  retry: () => void
}

export const CatalogContext = createContext<CatalogValue | undefined>(undefined)
