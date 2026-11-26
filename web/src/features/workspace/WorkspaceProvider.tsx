import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react'
import { checkWorkspace, getWorkspace, saveWorkspace } from '../../api/workspace.ts'
import { WorkspaceContext, type WorkspaceState, type WorkspaceValue } from './workspaceContext.ts'

const pollIntervalMs = 20_000

// Loads the shared-folder configuration and keeps its connection status fresh while the user is signed in.
export function WorkspaceProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<WorkspaceState>({ status: 'loading' })
  const [attempt, setAttempt] = useState(0)

  useEffect(() => {
    const controller = new AbortController()
    const load = (initial: boolean) =>
      getWorkspace(controller.signal)
        .then((workspace) => setState({ status: 'ready', workspace }))
        .catch((error: unknown) => {
          // Keep showing the last known status when a background refresh fails.
          if (!controller.signal.aborted && initial) setState({ status: 'error', error })
        })

    void load(true)
    const timer = window.setInterval(() => void load(false), pollIntervalMs)
    return () => {
      controller.abort()
      window.clearInterval(timer)
    }
  }, [attempt])

  const checkNow = useCallback(async () => {
    setState({ status: 'ready', workspace: await checkWorkspace() })
  }, [])

  const connect = useCallback(async (sharedPath: string) => {
    setState({ status: 'ready', workspace: await saveWorkspace(sharedPath) })
  }, [])

  const retry = useCallback(() => {
    setState({ status: 'loading' })
    setAttempt((n) => n + 1)
  }, [])

  const value = useMemo<WorkspaceValue>(() => ({ state, checkNow, connect, retry }), [state, checkNow, connect, retry])
  return <WorkspaceContext value={value}>{children}</WorkspaceContext>
}
