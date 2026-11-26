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

export interface FakeTeam {
  state: 'noWorkspace' | 'noTeam' | 'unrequested' | 'pending' | 'approved' | 'rejected' | 'revoked' | 'unreachable'
  role: 'admin' | 'member'
  requests: { key: string; deviceId: string; localAccountId: string; windowsSid: string; windowsUser: string; deviceName: string; displayName: string; requestedAt: string }[]
}

// A tiny in-memory stand-in for the local service, enforcing the antiforgery header like the real one.
export function installFakeApi(
  options: {
    accounts?: FakeAccount[]
    signedInAs?: string
    sharedPath?: string | null
    team?: Partial<FakeTeam>
    sync?: { pending?: number; blocked?: number; conflict?: number; lastSuccessAt?: string | null }
  } = {},
) {
  const accounts = [...(options.accounts ?? [{ username: 'ada', displayName: 'Ada', password: 'correct horse', preferredLocale: null }])]
  let signedIn = options.signedInAs
  const calls: RecordedCall[] = []
  let checkResult: 'up' | 'down' = 'up'
  const sharedPath = 'sharedPath' in options ? options.sharedPath : 'Z:\\TDM'
  const team: FakeTeam = { state: 'approved', role: 'admin', requests: [], ...options.team }
  const sync = { pending: 0, blocked: 0, conflict: 0, lastSuccessAt: null as string | null, running: false, ...options.sync }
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
    if (url === '/api/sync') return current ? Response.json(sync) : error(401, 'unauthenticated')
    if (url === '/api/sync/retry') {
      Object.assign(sync, { pending: 0, lastSuccessAt: '2026-11-26T11:00:00Z' })
      return Response.json(sync)
    }
    if (url.startsWith('/api/team')) return respondTeam(url, method, current !== undefined)
    return error(404, 'not-found')
  }

  const respondTeam = (url: string, method: string, signed: boolean): Response => {
    if (!signed) return error(401, 'unauthenticated')
    const status = () => {
      const state = !workspace.configured ? 'noWorkspace' : team.state
      return Response.json({
        state,
        deviceId: 'dev1',
        memberId: state === 'approved' ? 'm1' : null,
        displayName: state === 'approved' ? 'Ada' : null,
        role: state === 'approved' ? team.role : null,
        offline: false,
        requestedAt: state === 'pending' ? '2026-11-26T08:30:00Z' : null,
      })
    }
    if (url === '/api/team') return status()
    if (url === '/api/team/create') {
      if (team.state !== 'noTeam') return error(409, 'team-exists')
      team.state = 'approved'
      team.role = 'admin'
      return status()
    }
    if (url === '/api/team/join') {
      if (team.state === 'noTeam') return error(409, 'team-not-found')
      team.state = 'pending'
      return status()
    }
    if (team.state !== 'approved') return error(403, 'device-not-approved')
    if (url === '/api/team/members') {
      return Response.json({
        version: 1,
        members: [
          {
            memberId: 'm1',
            displayName: 'Ada',
            role: 'admin',
            enabled: true,
            devices: [{ deviceId: 'dev1', localAccountId: 'ada', deviceName: 'PC-ADA', approvalState: 'approved', decidedAt: '2026-11-26T07:00:00Z' }],
          },
        ],
      })
    }
    if (team.role !== 'admin') return error(403, 'device-not-approved')
    if (url === '/api/team/requests') return Response.json(team.requests)
    const decision = /^\/api\/team\/requests\/([^/]+)\/(approve|reject)$/.exec(url)
    if (decision && method === 'POST') {
      team.requests = team.requests.filter((r) => r.key !== decision[1])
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
  return {
    calls,
    accounts,
    workspace,
    team,
    sync,
    setCheckResult: (result: 'up' | 'down') => {
      checkResult = result
    },
  }
}
