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

export interface FakeNode {
  id: string
  parentId: string | null
  name: string
  directoryName: string
  archived: boolean
  version: number
}

export interface FakeProject {
  id: string
  name: string
  directoryName: string
  archived: boolean
  version: number
  categories: FakeNode[]
  folders: FakeNode[]
}

const node = (id: string, name: string, parentId: string | null = null): FakeNode => ({ id, parentId, name, directoryName: name, archived: false, version: 1 })

export const defaultProjects = (): FakeProject[] => [
  {
    id: 'p1',
    name: 'byd01',
    directoryName: 'byd01',
    archived: false,
    version: 1,
    categories: [node('c1', 'fighter'), node('c2', 'challenger'), node('c3', '2026 winter', 'c2')],
    folders: [node('f1', 'instructions')],
  },
]

// A tiny in-memory stand-in for the local service, enforcing the antiforgery header like the real one.
export function installFakeApi(
  options: {
    accounts?: FakeAccount[]
    signedInAs?: string
    sharedPath?: string | null
    team?: Partial<FakeTeam>
    sync?: { pending?: number; blocked?: number; conflict?: number; lastSuccessAt?: string | null }
    projects?: FakeProject[]
    experiments?: Record<string, unknown>[]
  } = {},
) {
  const projects = options.projects ?? defaultProjects()
  let nextId = 100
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
    if (url === '/api/catalog' || url.startsWith('/api/projects')) return respondCatalog(url, method, body, current !== undefined)
    if (url === '/api/sync') return current ? Response.json(sync) : error(401, 'unauthenticated')
    if (url === '/api/sync/retry') {
      Object.assign(sync, { pending: 0, lastSuccessAt: '2026-11-26T11:00:00Z' })
      return Response.json(sync)
    }
    if (url.startsWith('/api/team')) return respondTeam(url, method, current !== undefined)
    return error(404, 'not-found')
  }

  const experiments: Record<string, unknown>[] = options.experiments ?? []

  const respondExperiments = (url: string, method: string, body: Record<string, unknown> | undefined): Response => {
    const [path] = url.split('?')
    const match = /^\/api\/projects\/([^/]+)\/experiments(?:\/([^/]+)(\/validity)?)?$/.exec(path!)
    if (!match) return error(404, 'not-found')
    const [, projectId, id, validity] = match
    const me = team.role === 'admin' ? 'm1' : 'm2'
    const fieldsOf = (value: unknown) => value as Record<string, string | null>
    const invalid = (f: Record<string, string | null>) =>
      (['name', 'testDate', 'vin', 'vehicleModel'] as const).find((k) => !f[k] || String(f[k]).trim() === '') ?? (/^[A-Za-z0-9-]{3,32}$/.test(String(f.vin).trim()) ? null : 'vin')

    if (!id && method === 'GET') {
      const query = new URLSearchParams(url.split('?')[1] ?? '')
      const text = (query.get('q') ?? '').toLowerCase()
      const wanted = query.get('validity')
      const matches = experiments.filter(
        (e) => (!text || String(e.vin).toLowerCase().includes(text) || String(e.name).toLowerCase().includes(text)) && (!wanted || e.validity === wanted),
      )
      const page = Number(query.get('page') ?? 1)
      const size = Number(query.get('pageSize') ?? 25)
      return Response.json({ items: matches.slice((page - 1) * size, page * size), stale: false, total: matches.length, page, pageSize: size })
    }
    if (!id && method === 'POST') {
      const f = fieldsOf(body?.fields)
      const bad = invalid(f)
      if (bad) return error(400, 'field-invalid', bad)
      const created = {
        id: `e${experiments.length + 1}`, projectId, categoryId: body?.categoryId, ...f, vin: String(f.vin).trim().toUpperCase(),
        executorName: 'Ada', registeredBy: me, registeredByName: 'Ada', createdAt: '2026-11-26T08:00:00Z', updatedAt: '2026-11-26T08:00:00Z',
        validity: 'pending', version: 1, syncState: 'synced', syncError: null,
      }
      experiments.push(created)
      return Response.json(created, { status: 201 })
    }
    const target = experiments.find((e) => e.id === id) as Record<string, unknown> | undefined
    if (!target) return error(404, 'not-found')
    if (method === 'GET') return Response.json(target)
    if (validity) {
      if (team.role !== 'admin' && target.executorId !== me) return error(403, 'forbidden')
      Object.assign(target, { validity: body?.validity, version: Number(target.version) + 1 })
      return Response.json(target)
    }
    if (target.version !== body?.baseVersion) return error(409, 'version-conflict')
    const f = fieldsOf(body?.fields)
    const bad = invalid(f)
    if (bad) return error(400, 'field-invalid', bad)
    Object.assign(target, f, { version: Number(target.version) + 1 })
    return Response.json(target)
  }

  const respondCatalog = (url: string, method: string, body: Record<string, string | boolean | number> | undefined, signed: boolean): Response => {
    if (!signed) return error(401, 'unauthenticated')
    if (team.state !== 'approved') return error(403, 'device-not-approved')
    if (url === '/api/catalog') return Response.json({ projects, stale: false })

    const siblings = (list: FakeNode[], parentId: string | null) => list.filter((n) => n.parentId === parentId)
    const clash = (list: FakeNode[], name: string, parentId: string | null) =>
      siblings(list, parentId).some((n) => n.name.toLowerCase() === name.toLowerCase())
    const bad = (name: unknown) => typeof name !== 'string' || /[|/\\:*?"<>]/.test(name)

    if (url.includes('/experiments')) return respondExperiments(url, method, body)
    const route = /^\/api\/projects(?:\/([^/]+)(?:\/(categories|resource-folders)(?:\/([^/]+))?)?)?$/.exec(url.split('?')[0]!)
    if (!route) return error(404, 'not-found')
    const [, projectId, kind, itemId] = route
    const project = projects.find((p) => p.id === projectId)

    if (method === 'POST') {
      if (bad(body?.name)) return error(400, 'name-invalid', 'name')
      const name = String(body?.name).trim()
      if (!projectId) {
        if (projects.some((p) => p.name.toLowerCase() === name.toLowerCase())) return error(409, 'name-conflict')
        const created: FakeProject = { id: `p${nextId++}`, name, directoryName: name, archived: false, version: 1, categories: [], folders: [] }
        projects.push(created)
        return Response.json(created, { status: 201 })
      }
      if (!project) return error(404, 'not-found')
      if (project.archived) return error(409, 'archived')
      const list = kind === 'categories' ? project.categories : project.folders
      const parentId = kind === 'categories' ? ((body?.parentId as string | undefined) ?? null) : null
      if (clash(list, name, parentId)) return error(409, 'name-conflict')
      const created = node(`n${nextId++}`, name, parentId)
      list.push(created)
      return Response.json(created, { status: 201 })
    }

    if (method === 'PATCH') {
      if (team.role !== 'admin') return error(403, 'device-not-approved')
      const target = !kind ? project : (kind === 'categories' ? project?.categories : project?.folders)?.find((n) => n.id === itemId)
      if (!target) return error(404, 'not-found')
      if (target.version !== body?.baseVersion) return error(409, 'version-conflict')
      if (typeof body?.name === 'string') {
        if (bad(body.name)) return error(400, 'name-invalid', 'name')
        target.name = body.name.trim()
      }
      if (typeof body?.archived === 'boolean') target.archived = body.archived
      target.version++
      return new Response(null, { status: 204 })
    }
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
    projects,
    experiments,
    setCheckResult: (result: 'up' | 'down') => {
      checkResult = result
    },
  }
}
