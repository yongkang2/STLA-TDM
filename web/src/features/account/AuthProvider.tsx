import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react'
import { setUnauthenticatedHandler } from '../../api/client.ts'
import { clearViewCache } from '../../app/viewCache.ts'
import { getSession, login, logout, saveLocale } from '../../api/session.ts'
import { useI18n } from '../../i18n/useI18n.ts'
import { AuthContext, type AuthState, type AuthValue } from './authContext.ts'

export function AuthProvider({ children }: { children: ReactNode }) {
  const { locale, setLocale } = useI18n()
  const [state, setState] = useState<AuthState>({ status: 'loading' })
  const [attempt, setAttempt] = useState(0)

  useEffect(() => {
    const controller = new AbortController()
    getSession(controller.signal)
      .then((session) => {
        if (session.authenticated && session.account) {
          if (session.account.preferredLocale) setLocale(session.account.preferredLocale)
          setState({ status: 'authenticated', account: session.account })
        } else {
          setState({ status: 'anonymous' })
        }
      })
      .catch((error: unknown) => {
        if (!controller.signal.aborted) setState({ status: 'error', error })
      })
    return () => controller.abort()
  }, [attempt, setLocale])

  useEffect(() => {
    setUnauthenticatedHandler(() => setState((current) => (current.status === 'authenticated' ? { status: 'anonymous' } : current)))
    return () => setUnauthenticatedHandler(undefined)
  }, [])

  // The account keeps its own language; adopt it on sign-in, and save later changes.
  useEffect(() => {
    if (state.status !== 'authenticated' || state.account.preferredLocale === locale) return
    saveLocale(locale)
      .then(() =>
        setState((current) =>
          current.status === 'authenticated' ? { status: 'authenticated', account: { ...current.account, preferredLocale: locale } } : current,
        ),
      )
      .catch(() => undefined)
  }, [locale, state])

  const signIn = useCallback(
    async (username: string, password: string, remember: boolean) => {
      const account = await login(username, password, remember)
      if (account.preferredLocale) setLocale(account.preferredLocale)
      setState({ status: 'authenticated', account })
    },
    [setLocale],
  )

  const signOut = useCallback(async () => {
    await logout()
    clearViewCache()
    setState({ status: 'anonymous' })
  }, [])

  const retry = useCallback(() => {
    setState({ status: 'loading' })
    setAttempt((n) => n + 1)
  }, [])

  const value = useMemo<AuthValue>(() => ({ state, signIn, signOut, retry }), [state, signIn, signOut, retry])
  return <AuthContext value={value}>{children}</AuthContext>
}
