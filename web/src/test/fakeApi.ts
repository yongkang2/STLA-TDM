import { vi } from 'vitest'
import type { Locale } from '../i18n/messages.ts'

export interface FakeAccount {
  username: string
  displayName: string
  password: string
  preferredLocale: Locale | null
}

export interface RecordedCall {
  method: string
  url: string
  csrf: string | null
  body: unknown
}

export interface FakeWorkspace {
  configured: boolean
  sharedPath: string | null
  state: 'notConfigured' | 'checking' | 'connected' | 'disconnected' | 'readOnly'
  detail: string | null
  checkedAt: string | null
  lastConnectedAt: string | null
}

// A tiny in-memory stand-in for the local service, enforcing the antiforgery header like the real one.
export function installFakeApi(options: { accounts?: FakeAccount[]; signedInAs?: string; sharedPath?: string | null } = {}) {
  const accounts = [...(options.accounts ?? [{ username: 'ada', displayName: 'Ada', password: 'correct horse', preferredLocale: null }])]
  let signedIn = options.signedInAs
  const calls: RecordedCall[] = []
  let checkResult: 'up' | 'down' = 'up'
  const sharedPath = 'sharedPath' in options ? options.sharedPath : 'Z:\\TDM'
  const workspace: FakeWorkspace = {
    configured: Boolean(sharedPath),
    sharedPath: sharedPath ?? null,
    state: sharedPath ? 'connected' : 'notConfigured',
    detail: null,
    checkedAt: sharedPath ? '2026-11-26T08:00:00Z' : null,
    lastConnectedAt: sharedPath ? '2026-11-26T08:00:00Z' : null,
  }

  const error = (status: number, code: string, field?: string) => Response.json({ code, message: code, field }, { status })
  const info = (a: FakeAccount) => ({ id: a.username, username: a.username, displayName: a.displayName, preferredLocale: a.preferredLocale })

  const respond = (url: string, method: string, headers: Headers, body: Record<string, string | boolean> | undefined): Response => {
    if (method !== 'GET' && headers.get('X-CSRF-TOKEN') !== 'tok') return error(403, 'forbidden')
    const current = accounts.find((a) => a.username === signedIn)

    if (url === '/api/health') return Response.json({ product: 'STLA-TDM', version: '9.9.9' })
    if (url === '/api/session') {
      return Response.json({ authenticated: Boolean(current), account: current ? info(current) : null, csrfToken: 'tok' })
    }
    if (url === '/api/account/register') {
      if (String(body?.password).length < 8) return error(400, 'password-too-short', 'password')
      if (accounts.some((a) => a.username === body?.username)) return error(409, 'username-taken', 'username')
      const account: FakeAccount = {
        username: String(body?.username),
        displayName: String(body?.displayName),
        password: String(body?.password),
        preferredLocale: null,
      }
      accounts.push(account)
      return Response.json(info(account), { status: 201 })
    }
    if (url === '/api/session/login') {
      const account = accounts.find((a) => a.username === body?.username && a.password === body?.password)
      if (!account) return error(401, 'invalid-credentials')
      signedIn = account.username
      return Response.json(info(account))
    }
    if (url === '/api/session/logout') {
      signedIn = undefined
      return new Response(null, { status: 204 })
    }
    if (url === '/api/account/locale') {
      if (!current) return error(401, 'unauthenticated')
      current.preferredLocale = body?.locale as Locale
      return new Response(null, { status: 204 })
    }
    if (url === '/api/workspace') {
      if (!current) return error(401, 'unauthenticated')
      if (method === 'PUT') {
        const path = String(body?.sharedPath)
        if (path.includes('bad')) return error(400, 'shared-path-invalid', 'sharedPath')
        if (path.includes('missing')) return error(409, 'shared-disconnected', 'sharedPath')
        Object.assign(workspace, { configured: true, sharedPath: path, state: 'connected', checkedAt: '2026-11-26T09:00:00Z', lastConnectedAt: '2026-11-26T09:00:00Z' })
      }
      return Response.json(workspace)
    }
    if (url === '/api/workspace/check') {
      Object.assign(workspace, { checkedAt: '2026-11-26T10:00:00Z', ...(checkResult === 'down' ? { state: 'disconnected' } : { state: 'connected' }) })
      return Response.json(workspace)
    }
    return error(404, 'not-found')
  }

  const handle = (url: string, init?: RequestInit): Promise<Response> => {
    const method = init?.method ?? 'GET'
    const headers = new Headers(init?.headers)
    const body = init?.body ? (JSON.parse(String(init.body)) as Record<string, string | boolean>) : undefined
    calls.push({ method, url, csrf: headers.get('X-CSRF-TOKEN'), body })
    return Promise.resolve(respond(url, method, headers, body))
  }

  vi.stubGlobal('fetch', vi.fn(handle))
  return {
    calls,
    accounts,
    workspace,
    setCheckResult: (result: 'up' | 'down') => {
      checkResult = result
    },
  }
}
