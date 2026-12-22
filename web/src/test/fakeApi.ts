import { vi } from 'vitest'
import type { TestDefinition } from '../api/catalog.ts'
import type { ActivityItem } from '../api/overview.ts'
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
  offline: boolean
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
  description?: string
  icon?: string | null
  recordCount?: number
  fileCount?: number
  updatedAt?: string | null
  testDataFolderId?: string
  tests?: TestDefinition[]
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
    tests: [{ id: 't1', categoryId: 'c1', name: 'Cold start' }, { id: 't2', categoryId: 'c3', name: 'Winter test' }],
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
    registration?: { syncState?: 'synced' | 'pending'; failures?: number }
    activity?: ActivityItem[]
  } = {},
) {
  const activity = options.activity ?? []
  const projects = options.projects ?? defaultProjects()
  let nextId = 100
  let registrationFailures = options.registration?.failures ?? 0
  const accounts = [...(options.accounts ?? [{ username: 'ada', displayName: 'Ada', password: 'correct horse', preferredLocale: null }])]
  let signedIn = options.signedInAs
  const calls: RecordedCall[] = []
  let checkResult: 'up' | 'down' = 'up'
  const sharedPath = 'sharedPath' in options ? options.sharedPath : 'Z:\\TDM'
  const team: FakeTeam = { state: 'approved', role: 'admin', offline: false, requests: [], ...options.team }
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

  const respond = (url: string, method: string, headers: Headers, body: Record<string, string | boolean> | undefined, blobSize?: number): Response => {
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
    if (url === '/api/maintenance/backup' && method === 'GET') {
      return Response.json({ path: null, createdAt: null })
    }
    if (url === '/api/computer') {
      if (!current) return error(401, 'unauthenticated')
      return Response.json({ computerName: 'LAB-PC-07', windowsUser: 'ada.lin', dataPath: 'C:\\Users\\ada\\AppData\\Local\\STLA-TDM', version: '1.2.3' })
    }
    if (url === '/api/computer/open-data') {
      if (!current) return error(401, 'unauthenticated')
      return new Response(null, { status: 204 })
    }
    if (url === '/api/workspace/check') {
      Object.assign(workspace, { checkedAt: '2026-11-26T10:00:00Z', ...(checkResult === 'down' ? { state: 'disconnected' } : { state: 'connected' }) })
      return Response.json(workspace)
    }
    if (url.startsWith('/api/uploads') || /\/(experiments|resource-folders)\/[^/]+\/uploads$/.test(url) || /\/resources\/search/.test(url) || /\/record-files/.test(url) || /\/uploads\/[^/]+\/(entries|withdraw|download|move)/.test(url) || /^\/api\/projects\/[^/]+\/search(\?|$)/.test(url)) return current ? respondUploads(url, method, body, blobSize) : error(401, 'unauthenticated')
    if (url === '/api/catalog' || url.startsWith('/api/projects')) return respondCatalog(url, method, body, current !== undefined)
    if (url.startsWith('/api/overview/activity?')) {
      if (!current) return error(401, 'unauthenticated')
      const query = new URLSearchParams(url.split('?')[1])
      const from = Date.parse(query.get('from') ?? '')
      const to = Date.parse(query.get('to') ?? '')
      const projectId = query.get('projectId')
      return Response.json({
        items: activity.filter((item) => Date.parse(item.at) >= from && Date.parse(item.at) < to && (!projectId || item.projectId === projectId)),
        stale: false,
      })
    }
    if (url === '/api/sync') return current ? Response.json(sync) : error(401, 'unauthenticated')
    if (url === '/api/sync/retry') {
      Object.assign(sync, { pending: 0, lastSuccessAt: '2026-11-26T11:00:00Z' })
      return Response.json(sync)
    }
    if (url.startsWith('/api/team')) return respondTeam(url, method, current !== undefined)
    return error(404, 'not-found')
  }

  const experiments: Record<string, unknown>[] = options.experiments ?? []
  for (const record of experiments) {
    record.testId ??= projects.find((project) => project.id === record.projectId)?.tests?.find((test) => test.categoryId === record.categoryId)?.id
  }

  interface FakeUpload {
    projectFolderId?: string
    itemId: string
    projectId: string
    experimentId: string
    kind: string
    rootName: string
    comment: string | null
    entries: Map<string, { kind: string; size: number }>
    published: boolean
    state?: 'staging' | 'failed'
    withdrawn?: boolean
    uploadedBy?: string
    // Set for a resource folder; experimentId then holds the folder's id.
    folder?: boolean
  }
  const uploads: FakeUpload[] = []
  // Organization history, newest first like the real endpoint.
  const history: Record<string, unknown>[] = []
  const folderPath = (project: FakeProject, id: string | null): string[] => {
    const names: string[] = []
    for (let n = project.folders.find((f) => f.id === id); n; n = project.folders.find((f) => f.id === n?.parentId)) names.unshift(n.name)
    return names
  }
  const record = (kind: string, subjectId: string, subjectName: string, from: string[], to: string[], recordId: string | null = null) =>
    history.unshift({
      seq: 200 - history.length, at: '2026-11-27T09:00:00Z', actorId: team.role === 'admin' ? 'm1' : 'm2', actorName: team.role === 'admin' ? 'Ada' : 'Bob',
      kind, subjectId, subjectName, from, to, recordId,
    })
  // `failNextPut` makes the next file with that relative path fail once, to exercise per-item retry.
  const uploadFaults = { failNextPut: null as string | null, withdrawnElsewhere: false }

  const respondUploads = (url: string, method: string, body: Record<string, unknown> | undefined, blobSize: number | undefined): Response => {
    const [path, queryText] = url.split('?')
    const query = new URLSearchParams(queryText ?? '')
    const view = (u: FakeUpload) => ({
      itemId: u.itemId, kind: u.kind, rootName: u.rootName, byteSize: [...u.entries.values()].reduce((s, e) => s + e.size, 0),
      entryCount: u.entries.size, comment: u.comment, uploadedBy: u.uploadedBy ?? 'm1', uploadedByName: 'Ada', uploadedAt: '2026-11-26T09:00:00Z',
      withdrawn: Boolean(u.withdrawn), withdrawnByName: u.withdrawn ? 'Ada' : null, withdrawnAt: u.withdrawn ? '2026-11-26T10:00:00Z' : null,
      withdrawalPending: false, state: u.published ? 'published' : u.state ?? 'staging', errorCode: null, parentId: u.experimentId, folderId: u.folder ? u.experimentId : u.projectFolderId ?? null, recordId: u.folder ? null : u.experimentId,
    })
    const uploadHistory = (u: FakeUpload, kind: string) => {
      const owner = !u.folder && experiments.find((e) => e.id === u.experimentId)
      if (owner) ((owner.history ??= []) as unknown[]).push({
        seq: 200 + (owner.history as unknown[]).length, at: '2026-11-27T09:00:00Z', actorId: 'm1', actorName: 'Ada', kind,
        changes: [{ field: 'fileName', before: null, after: u.rootName }, { field: 'comment', before: null, after: u.comment }],
      })
    }
    const listed = /^\/api\/projects\/([^/]+)\/(experiments|resource-folders)\/([^/]+)\/uploads$/.exec(path!)
    if (listed) return Response.json(uploads.filter((u) => (listed[2] === 'resource-folders' ? (u.folder ? u.experimentId : u.projectFolderId ?? `test-data-${u.projectId}`) === listed[3] : !u.folder && u.experimentId === listed[3])).map(view))
    if (/^\/api\/projects\/[^/]+\/search$/.test(path!)) {
      const raw = (query.get('q') ?? '').trim()
      const q = raw.toLowerCase()
      const size = Number(query.get('pageSize') ?? 10)
      const slice = <T,>(all: T[], pageParam: string | null) => {
        const page = Number(pageParam ?? 1)
        return { items: all.slice((page - 1) * size, page * size), total: all.length, page, pageSize: size }
      }
      const projectId = /^\/api\/projects\/([^/]+)\//.exec(path!)![1]
      const records = experiments.filter((e) => e.projectId === projectId && [e.vin, e.name].some((v) => String(v).toLowerCase().includes(q)))
      const files = uploads
        .filter((u) => u.projectId === projectId && u.published && !u.withdrawn)
        .map((u) => ({ u, matches: [...u.entries].filter(([p, e]) => e.kind === 'file' && p && p.toLowerCase().includes(q)).map(([p]) => p) }))
        .filter(({ u, matches }) => u.rootName.toLowerCase().includes(q) || matches.length > 0)
        .map(({ u, matches }) => {
          const record = u.folder ? undefined : experiments.find((e) => e.id === u.experimentId)
          return {
            item: view(u), source: u.folder ? 'folder' : 'record', recordId: record ? u.experimentId : null, vin: record?.vin ?? null,
            testName: record?.name ?? null, testDate: record?.testDate ?? null, folderId: u.folder ? u.experimentId : null,
            folderPath: u.folder ? ['instructions'] : [], matches,
          }
        })
      return Response.json({ query: raw, stale: false, records: slice(records, query.get('recordPage')), files: slice(files, query.get('filePage')) })
    }
    if (/^\/api\/projects\/[^/]+\/resources\/search$/.test(path!)) {
      const q = (query.get('q') ?? '').toLowerCase()
      const hits = uploads
        .filter((u) => u.folder && u.published && !u.withdrawn)
        .map((u) => ({ u, matches: [...u.entries].filter(([p, e]) => e.kind === 'file' && p && p.toLowerCase().includes(q)).map(([p]) => p) }))
        .filter(({ u, matches }) => u.rootName.toLowerCase().includes(q) || matches.length > 0)
      return Response.json(hits.map(({ u, matches }) => ({ item: view(u), folderId: u.experimentId, folderName: 'instructions', matches })))
    }
    if (/^\/api\/projects\/[^/]+\/record-files$/.test(path!)) {
      const wanted = query.get('recordId')
      return Response.json(uploads
        .filter((u) => !u.folder && u.published && !u.withdrawn && (!wanted || u.experimentId === wanted))
        .map((u) => {
          const record = experiments.find((e) => e.id === u.experimentId)
          return { item: view(u), recordId: u.experimentId, vin: record?.vin ?? '', testName: record?.name ?? '', testDate: record?.testDate ?? '' }
        }))
    }
    if (path === '/api/uploads' && method === 'POST') {
      const parent = String(body?.experimentId ?? body?.folderId)
      const clash = uploads.some((u) => u.published && !u.withdrawn && u.experimentId === parent && u.rootName.toLowerCase() === String(body?.name).toLowerCase())
      if (clash) return error(409, 'name-conflict', 'name')
      if (!uploads.some((u) => u.itemId === body?.itemId)) {
        uploads.push({
          itemId: String(body?.itemId), projectId: String(body?.projectId), experimentId: parent, folder: Boolean(body?.folderId), kind: String(body?.kind),
          rootName: String(body?.name), comment: (body?.comment as string | null) ?? null, entries: new Map(), published: false,
        })
      }
      const existing = uploads.find(u => u.itemId === body?.itemId)!
      const selected = new Set((body?.source as { path: string }[] | undefined)?.map(e => e.path))
      const missingDirectories = [...existing.entries].filter(([path, entry]) => entry.kind === 'directory' && !selected.has(path)).map(([path]) => path)
      return Response.json({ itemId: body?.itemId, missingDirectories }, { status: 201 })
    }
    const access = /^\/api\/projects\/([^/]+)\/uploads\/([^/]+)\/(entries|withdraw|download|move)$/.exec(path!)
    if (access) {
      const target = uploads.find((u) => u.itemId === access[2])
      if (!target) return error(404, 'not-found')
      if (access[3] === 'move') {
        const project = projects.find((p) => p.id === access[1])
        const destination = project?.folders.find((f) => f.id === body?.folderId)
        if (target.withdrawn) return error(409, 'withdrawn')
        if (!destination) return error(404, 'not-found')
        if (destination.archived) return error(409, 'archived')
        if (destination.id === (target.folder ? target.experimentId : target.projectFolderId)) return error(409, 'invalid-target')
        if (uploads.some((u) => u.published && !u.withdrawn && (u.folder ? u.experimentId : u.projectFolderId) === destination.id && u.rootName.toLowerCase() === target.rootName.toLowerCase()))
          return error(409, 'name-conflict')
        const fromId = target.folder ? target.experimentId : target.projectFolderId
        const from = project && fromId ? folderPath(project, fromId) : []
        if (target.folder) target.experimentId = destination.id
        else target.projectFolderId = destination.id
        record('material-moved', target.itemId, target.rootName, from, project ? folderPath(project, destination.id) : [], target.folder ? null : target.experimentId)
        return new Response(null, { status: 204 })
      }
      if (access[3] === 'withdraw') {
        if (team.role !== 'admin') return error(403, 'forbidden')
        if (!target.withdrawn) uploadHistory(target, 'withdrawn')
        target.withdrawn = true
        const owner = experiments.find((e) => e.id === target.experimentId)
        if (owner) owner.attachmentCount = uploads.filter((u) => u.experimentId === target.experimentId && u.published && !u.withdrawn).length
        return Response.json({ itemId: target.itemId, withdrawn: true })
      }
      if (target.withdrawn || uploadFaults.withdrawnElsewhere) return error(409, 'withdrawn')
      if (access[3] === 'download') return new Response('data')
      return Response.json([...target.entries].map(([p, e]) => ({ path: p, entryKind: e.kind, size: e.size, sha256: null })))
    }
    const route = /^\/api\/uploads\/([^/]+)\/(files|directories|complete)$/.exec(path!)
    const upload = uploads.find((u) => u.itemId === route?.[1])
    if (!route || !upload) return error(404, 'not-found')
    if (route[2] === 'files') {
      const relative = query.get('path') ?? ''
      if (uploadFaults.failNextPut === relative) {
        uploadFaults.failNextPut = null
        return error(409, 'lock-busy')
      }
      upload.entries.set(relative, { kind: 'file', size: blobSize ?? 0 })
      return Response.json({ relPath: relative })
    }
    if (route[2] === 'directories') {
      upload.entries.set(String(body?.path), { kind: 'directory', size: 0 })
      return Response.json({ relPath: body?.path })
    }
    const expected = ((body?.entries ?? []) as { path: string; kind: string; size: number }[]).map((e) => `${e.path}|${e.kind}|${e.size}`).sort()
    const have = [...upload.entries].map(([p, e]) => `${p}|${e.kind}|${e.size}`).sort()
    if (expected.join('\n') !== have.join('\n')) return error(409, 'upload-incomplete')
    if (!upload.published) uploadHistory(upload, 'uploaded')
    upload.published = true
    const experiment = experiments.find((e) => e.id === upload.experimentId)
    if (experiment) experiment.attachmentCount = uploads.filter((u) => u.experimentId === upload.experimentId && u.published && !u.withdrawn).length
    return Response.json({ itemId: upload.itemId, kind: upload.kind, rootName: upload.rootName, state: 'published' })
  }

  const respondExperiments = (url: string, method: string, body: Record<string, unknown> | undefined): Response => {
    const [path] = url.split('?')
    const match = /^\/api\/projects\/([^/]+)\/experiments(?:\/([^/]+)(\/validity|\/history)?)?$/.exec(path!)
    if (!match) return error(404, 'not-found')
    const [, projectId, id, action] = match
    if (id === 'battery-options') return Response.json([...new Set(experiments.filter((record) => record.projectId === projectId).sort((a, b) => String(b.updatedAt).localeCompare(String(a.updatedAt))).map((record) => record.batteryConfig).filter(Boolean))].slice(0, 5))
    const validity = action === '/validity'
    const me = team.role === 'admin' ? 'm1' : 'm2'
    const fieldsOf = (value: unknown) => value as Record<string, string | null>
    const invalid = (f: Record<string, string | null>) =>
      (['name', 'vin'] as const).find((k) => !f[k] || String(f[k]).trim() === '') ?? (/^[A-Za-z0-9._-]{1,32}$/.test(String(f.vin).trim()) ? null : 'vin')

    if (id === 'import' && method === 'POST') {
      const sent = (body?.rows ?? []) as { row: number; validity: string; fields: Record<string, string | null> }[]
      const results = sent.map((r) => {
        const bad = invalid(r.fields)
        if (bad) return { row: r.row, status: 'invalid', id: null, field: bad, code: 'field-invalid' }
        const createdId = `e${experiments.length + 1}`
        experiments.push({
          id: createdId, projectId, categoryId: body?.categoryId, testId: body?.testId, ...r.fields, vin: String(r.fields.vin).trim().toUpperCase(),
          executorName: 'Ada', registeredBy: me, registeredByName: 'Ada', createdAt: '2026-11-26T08:00:00Z', updatedAt: '2026-11-26T08:00:00Z',
          validity: r.validity, version: 1, syncState: 'synced', syncError: null, attachmentCount: 0,
        })
        return { row: r.row, status: 'created', id: createdId, field: null, code: null }
      })
      const created = results.filter((r) => r.status === 'created').length
      return Response.json({ created, notCreated: results.length - created, rows: results })
    }    if (!id && method === 'GET') {
      const query = new URLSearchParams(url.split('?')[1] ?? '')
      const text = (query.get('q') ?? '').toLowerCase()
      const wanted = query.get('validity')
      const testId = query.get('testId')
      const matches = experiments.filter(
        (e) => e.projectId === projectId && (!text || String(e.vin).toLowerCase().includes(text) || String(e.name).toLowerCase().includes(text)) && (!wanted || e.validity === wanted) && (!testId || e.testId === testId),
      )
      const page = Number(query.get('page') ?? 1)
      const size = Number(query.get('pageSize') ?? 25)
      return Response.json({ items: matches.slice((page - 1) * size, page * size), stale: false, total: matches.length, page, pageSize: size })
    }
    if (!id && method === 'POST') {
      const f = fieldsOf(body?.fields)
      const bad = invalid(f)
      if (bad) return error(400, 'field-invalid', bad)
      if (registrationFailures > 0) {
        registrationFailures -= 1
        return error(409, 'shared-disconnected')
      }
      const retried = experiments.find((e) => e.opId === body?.opId)
      if (retried) return Response.json(retried, { status: 201 })
      const created = {
        id: `e${experiments.length + 1}`, opId: body?.opId, projectId, categoryId: body?.categoryId ?? '', testId: body?.testId, ...f, vin: String(f.vin).trim().toUpperCase(),
        testDate: f.testDate ?? '', vehicleModel: f.vehicleModel ?? '', executorId: f.executorId ?? '', executorName: '',
        registeredBy: me, registeredByName: 'Ada', createdAt: '2026-11-26T08:00:00Z', updatedAt: '2026-11-26T08:00:00Z',
        validity: 'pending', version: options.registration?.syncState === 'pending' ? 0 : 1, syncState: options.registration?.syncState ?? 'synced', syncError: null,
      }
      experiments.push(created)
      return Response.json(created, { status: 201 })
    }
    const target = experiments.find((e) => e.id === id) as Record<string, unknown> | undefined
    if (!target) return error(404, 'not-found')
    if (method === 'GET' && action === '/history') return Response.json((target.history as unknown[] | undefined) ?? [])
    if (method === 'GET') return Response.json(target)
    const record = (kind: string, changes: { field: string; before: unknown; after: unknown }[]) =>
      ((target.history ??= []) as unknown[]).push({ seq: 100 + ((target.history as unknown[]).length), at: '2026-11-27T09:00:00Z', actorId: me, actorName: me === 'm1' ? 'Ada' : 'Bob', kind, changes })
    if (validity) {
      if (target.registeredBy !== me) return error(403, 'forbidden')
      record('validity', [{ field: 'validity', before: target.validity, after: body?.validity }])
      Object.assign(target, { validity: body?.validity, version: Number(target.version) + 1 })
      return Response.json(target)
    }
    if (target.version !== body?.baseVersion) return error(409, 'version-conflict')
    const f = fieldsOf(body?.fields)
    const bad = invalid(f)
    if (bad) return error(400, 'field-invalid', bad)
    record('edited', Object.keys(f).filter((k) => (target[k] ?? null) !== (f[k] ?? null) && (target[k] || f[k])).map((k) => ({ field: k, before: target[k] || null, after: f[k] || null })))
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
    const ensureProject = /^\/api\/projects\/([^/]+)\/test-data-folder$/.exec(url)?.[1]
    if (ensureProject && method === 'POST') {
      const project = projects.find(p => p.id === ensureProject)
      if (!project) return error(404, 'not-found')
      const id = `test-data-${project.id}`
      project.testDataFolderId = id
      let folder = project.folders.find(f => f.id === id)
      if (!folder) { folder = node(id, 'Test data'); project.folders.push(folder) }
      return Response.json(folder)
    }
    const testProject = /^\/api\/projects\/([^/]+)\/tests$/.exec(url)?.[1]
    if (testProject && method === 'POST') {
      const target = projects.find((project) => project.id === testProject)
      const parent = target?.categories.find((category) => category.id === body?.parentId)
      if (!target || !parent) return error(404, 'not-found')
      if (target.categories.some((category) => category.parentId === parent.id)) return error(409, 'category-not-leaf')
      const name = String(body?.name).trim()
      if (target.tests?.some((test) => test.categoryId === parent.id && test.name.toLowerCase() === name.toLowerCase()))
        return error(409, 'name-conflict')
      const created = { id: `t${nextId++}`, categoryId: parent.id, name }
      target.tests ??= []
      target.tests.push(created)
      return Response.json(created, { status: 201 })
    }
    const organization = /^\/api\/projects\/([^/]+)\/(organization-history|resource-folders\/([^/]+)\/move)$/.exec(url)
    if (organization) {
      const owner = projects.find((p) => p.id === organization[1])
      if (!owner) return error(404, 'not-found')
      if (organization[2] === 'organization-history') return Response.json(history)
      const moved = owner.folders.find((f) => f.id === organization[3])
      if (!moved) return error(404, 'not-found')
      if (moved.version !== body?.baseVersion) return error(409, 'version-conflict')
      const parentId = (body?.parentId as string | null | undefined) || null
      const destination = parentId ? owner.folders.find((f) => f.id === parentId) : undefined
      if (parentId && !destination) return error(404, 'not-found')
      if (destination?.archived || moved.archived) return error(409, 'archived')
      for (let n = destination; n; n = owner.folders.find((f) => f.id === n?.parentId)) if (n.id === moved.id) return error(409, 'invalid-target')
      if (parentId === moved.parentId) return error(409, 'invalid-target')
      if (clash(owner.folders, moved.name, parentId)) return error(409, 'name-conflict')
      const from = folderPath(owner, moved.id)
      moved.parentId = parentId
      moved.version++
      record('folder-moved', moved.id, moved.name, from, folderPath(owner, moved.id))
      return new Response(null, { status: 204 })
    }
    const route = /^\/api\/projects(?:\/([^/]+)(?:\/(categories|resource-folders)(?:\/([^/]+))?)?)?$/.exec(url.split('?')[0]!)
    if (!route) return error(404, 'not-found')
    const [, projectId, kind, itemId] = route
    const project = projects.find((p) => p.id === projectId)

    if (method === 'POST') {
      if (bad(body?.name)) return error(400, 'name-invalid', 'name')
      const name = String(body?.name).trim()
      if (!projectId) {
        if (projects.some((p) => p.name.toLowerCase() === name.toLowerCase())) return error(409, 'name-conflict')
        const description = typeof body?.description === 'string' ? body.description.trim() : ''
        const icon = typeof body?.icon === 'string' ? body.icon : null
        const created: FakeProject = { id: `p${nextId++}`, name, description, icon, directoryName: name, archived: false, version: 1, categories: [], folders: [] }
        projects.push(created)
        return Response.json(created, { status: 201 })
      }
      if (!project) return error(404, 'not-found')
      if (project.archived) return error(409, 'archived')
      const list = kind === 'categories' ? project.categories : project.folders
      const parentId = (body?.parentId as string | undefined) ?? null
      if (clash(list, name, parentId)) return error(409, 'name-conflict')
      const created = node(`n${nextId++}`, name, parentId)
      list.push(created)
      return Response.json(created, { status: 201 })
    }

    if (method === 'PATCH') {
      // Any approved member renames a folder; everything else stays with administrators.
      if (team.role !== 'admin' && !(kind === 'resource-folders' && typeof body?.archived !== 'boolean')) return error(403, 'device-not-approved')
      const target = !kind ? project : (kind === 'categories' ? project?.categories : project?.folders)?.find((n) => n.id === itemId)
      if (!target) return error(404, 'not-found')
      if (target.version !== body?.baseVersion) return error(409, 'version-conflict')
      if (typeof body?.name === 'string') {
        if (bad(body.name)) return error(400, 'name-invalid', 'name')
        const list = kind === 'categories' ? project?.categories : kind === 'resource-folders' ? project?.folders : undefined
        if (list && (target as FakeNode).parentId !== undefined && list.some((n) => n.id !== target.id && n.parentId === (target as FakeNode).parentId && n.name.toLowerCase() === String(body.name).trim().toLowerCase()))
          return error(409, 'name-conflict', 'name')
        if (kind === 'resource-folders' && project && target.name !== body.name.trim()) {
          const before = folderPath(project, target.id)
          const renamed = body.name.trim()
          record('folder-renamed', target.id, renamed, before, [...before.slice(0, -1), renamed])
        }
        target.name = body.name.trim()
      }
      if (typeof body?.archived === 'boolean') target.archived = body.archived
      if (!kind && project && body?.details && typeof body.details === 'object') {
        const details = body.details as Record<string, unknown>
        project.description = typeof details.description === 'string' ? details.description.trim() : ''
        project.icon = typeof details.icon === 'string' ? details.icon : null
      }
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
        offline: state === 'approved' && team.offline,
        requestedAt: state === 'pending' ? '2026-11-26T08:30:00Z' : null,
        application: { displayName: 'Ada', deviceName: 'PC-ADA', windowsUser: 'ada' },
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
    const isJson = typeof init?.body === 'string'
    const body = isJson ? (JSON.parse(String(init.body)) as Record<string, string | boolean>) : undefined
    calls.push({ method, url, csrf: headers.get('X-CSRF-TOKEN'), body })
    return Promise.resolve(respond(url, method, headers, body, init?.body instanceof Blob ? init.body.size : undefined))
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
    uploads,
    uploadFaults,
    setCheckResult: (result: 'up' | 'down') => {
      checkResult = result
    },
  }
}
