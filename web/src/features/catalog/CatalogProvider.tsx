import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react'
import * as api from '../../api/catalog.ts'
import { ApiError } from '../../api/client.ts'
import { keepIfEqual, startPolling } from '../../app/polling.ts'
import { useTeam } from '../team/useTeam.ts'
import { CatalogContext, type CatalogState, type CatalogValue } from './catalogContext.ts'

const pollIntervalMs = 20_000

// Loads vehicles, categories, and resource folders once this computer is approved, and keeps them fresh.
export function CatalogProvider({ children }: { children: ReactNode }) {
  const { state: team } = useTeam()
  const approved = team.status === 'ready' && team.team.state === 'approved'
  const [state, setState] = useState<CatalogState>({ status: 'loading' })
  const [attempt, setAttempt] = useState(0)

  useEffect(() => {
    if (!approved) return
    const controller = new AbortController()
    const load = (initial: boolean) =>
      api
        .getCatalog(controller.signal)
        .then((catalog) => setState((prev) => prev.status === 'ready' && keepIfEqual(prev.catalog, catalog) === prev.catalog ? prev : { status: 'ready', catalog }))
        .catch((error: unknown) => {
          if (!controller.signal.aborted && initial) setState({ status: 'error', error })
        })

    void load(true)
    const stop = startPolling(() => void load(false), pollIntervalMs)
    return () => {
      controller.abort()
      stop()
    }
  }, [approved, attempt])

  const refresh = useCallback(async () => {
    setState({ status: 'ready', catalog: await api.getCatalog() })
  }, [])

  const value = useMemo<CatalogValue>(
    () => ({
      state,
      createProject: async (name, details, opId) => {
        const project = await api.createProject(name, details, opId)
        await refresh()
        return project
      },
      createCategory: async (projectId, name, parentId) => {
        const node = await api.createCategory(projectId, name, parentId)
        await refresh()
        return node
      },
      createTest: async (projectId, categoryId, name) => {
        const test = await api.createTest(projectId, categoryId, name)
        await refresh()
        return test
      },
      createFolder: async (projectId, name, parentId) => {
        const node = await api.createFolder(projectId, name, parentId)
        await refresh()
        return node
      },
      change: async (kind, projectId, id, change, baseVersion, opId) => {
        try {
          await api.changeNode(kind, projectId, id, change, baseVersion, opId)
        } catch (error) {
          if (kind === 'project' && error instanceof ApiError && error.code === 'version-conflict')
            await refresh().catch(() => undefined)
          throw error
        }
        await refresh()
      },
      moveFolder: async (projectId, id, parentId, baseVersion) => {
        await api.moveFolder(projectId, id, parentId, baseVersion)
        await refresh()
      },
      refresh,
      retry: () => {
        setState({ status: 'loading' })
        setAttempt((n) => n + 1)
      },
    }),
    [state, refresh],
  )

  return <CatalogContext value={value}>{children}</CatalogContext>
}
