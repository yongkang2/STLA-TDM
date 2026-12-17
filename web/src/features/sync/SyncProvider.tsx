import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react'
import { getSync, retrySync, type SyncStatus } from '../../api/sync.ts'
import { keepIfEqual, startPolling } from '../../app/polling.ts'
import { SyncContext, type SyncValue } from './syncContext.ts'

const pollIntervalMs = 15_000

// Keeps the count of changes saved on this computer and still waiting to be published.
export function SyncProvider({ children }: { children: ReactNode }) {
  const [status, setStatus] = useState<SyncStatus>()

  useEffect(() => {
    const controller = new AbortController()
    const load = () =>
      getSync(controller.signal)
        .then((next) => setStatus((prev) => keepIfEqual(prev, next)))
        .catch(() => undefined)

    void load()
    const stop = startPolling(() => void load(), pollIntervalMs)
    return () => {
      controller.abort()
      stop()
    }
  }, [])

  const syncNow = useCallback(async () => {
    setStatus(await retrySync())
  }, [])

  const value = useMemo<SyncValue>(() => ({ status, syncNow }), [status, syncNow])
  return <SyncContext value={value}>{children}</SyncContext>
}
