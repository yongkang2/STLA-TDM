import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react'
import { createTeam, getTeam, joinTeam } from '../../api/team.ts'
import { keepIfEqual, startPolling } from '../../app/polling.ts'
import { TeamContext, type TeamState, type TeamValue } from './teamContext.ts'

const pollIntervalMs = 20_000

// Tracks whether this computer is approved for the team, re-checking while the user is signed in.
export function TeamProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<TeamState>({ status: 'loading' })
  const [attempt, setAttempt] = useState(0)

  useEffect(() => {
    const controller = new AbortController()
    const load = (initial: boolean) =>
      getTeam(controller.signal)
        .then((team) => setState((prev) => prev.status === 'ready' && keepIfEqual(prev.team, team) === prev.team ? prev : { status: 'ready', team }))
        .catch((error: unknown) => {
          if (!controller.signal.aborted && initial) setState({ status: 'error', error })
        })

    void load(true)
    const stop = startPolling(() => void load(false), pollIntervalMs)
    return () => {
      controller.abort()
      stop()
    }
  }, [attempt])

  const refresh = useCallback(async () => {
    setState({ status: 'ready', team: await getTeam() })
  }, [])
  const create = useCallback(async () => {
    setState({ status: 'ready', team: await createTeam() })
  }, [])
  const join = useCallback(async (displayName: string) => {
    setState({ status: 'ready', team: await joinTeam(displayName) })
  }, [])
  const retry = useCallback(() => {
    setState({ status: 'loading' })
    setAttempt((n) => n + 1)
  }, [])

  const value = useMemo<TeamValue>(() => ({ state, refresh, create, join, retry }), [state, refresh, create, join, retry])
  return <TeamContext value={value}>{children}</TeamContext>
}
