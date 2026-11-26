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

// A tiny in-memory stand-in for the local service, enforcing the antiforgery header like the real one.
export function installFakeApi(options: { accounts?: FakeAccount[]; signedInAs?: string } = {}) {
  const accounts = [...(options.accounts ?? [{ username: 'ada', displayName: 'Ada', password: 'correct horse', preferredLocale: null }])]
  let signedIn = options.signedInAs
  const calls: RecordedCall[] = []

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
  return { calls, accounts }
}
