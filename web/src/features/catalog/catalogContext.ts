import { createContext } from 'react'
import type { Catalog, NodeKind, NodeView, ProjectView } from '../../api/catalog.ts'

export type CatalogState =
  | { status: 'loading' }
  | { status: 'ready'; catalog: Catalog }
  | { status: 'error'; error: unknown }

export interface CatalogValue {
  state: CatalogState
  createProject: (name: string) => Promise<ProjectView>
  createCategory: (projectId: string, name: string, parentId?: string) => Promise<NodeView>
  createFolder: (projectId: string, name: string) => Promise<NodeView>
  change: (kind: NodeKind, projectId: string, id: string, change: { name?: string; archived?: boolean }, baseVersion: number) => Promise<void>
  retry: () => void
}

export const CatalogContext = createContext<CatalogValue | undefined>(undefined)
