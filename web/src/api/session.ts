import type { Locale } from '../i18n/messages.ts'
import { apiFetch, postJson, setCsrfToken } from './client.ts'

export interface AccountInfo {
  id: string
  username: string
  displayName: string
  preferredLocale: Locale | null
}

export interface SessionResponse {
  authenticated: boolean
  account: AccountInfo | null
  csrfToken: string
}

export async function getSession(signal?: AbortSignal): Promise<SessionResponse> {
  const session = await apiFetch<SessionResponse>('/api/session', { signal })
  setCsrfToken(session.csrfToken)
  return session
}

export function register(username: string, displayName: string, password: string) {
  return postJson<AccountInfo>('/api/account/register', { username, displayName, password })
}

// The antiforgery token is bound to the signed-in identity, so a fresh session is fetched after each change.
export async function login(username: string, password: string, remember: boolean): Promise<AccountInfo> {
  const account = await postJson<AccountInfo>('/api/session/login', { username, password, remember })
  await getSession()
  return account
}

export async function logout(): Promise<void> {
  await postJson<void>('/api/session/logout')
  await getSession()
}

export function saveLocale(locale: Locale) {
  return apiFetch<void>('/api/account/locale', {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ locale }),
  })
}
