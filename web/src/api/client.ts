export type ApiErrorCode =
  | 'shared-disconnected'
  | 'shared-path-invalid'
  | 'shared-permission-denied'
  | 'unsupported-format'
  | 'roster-corrupt'
  | 'team-exists'
  | 'team-not-found'
  | 'device-not-approved'
  | 'already-approved'
  | 'last-admin'
  | 'name-invalid'
  | 'archived'
  | 'project-recycled'
  | 'lock-busy'
  | 'log-corrupt'
  | 'field-invalid'
  | 'category-not-leaf'
  | 'category-depth'
  | 'category-has-tests'
  | 'path-invalid'
  | 'upload-incomplete'
  | 'staging-missing'
  | 'withdrawn'
  | 'recovery-failed'
  | 'recovery-mode'
  | 'forbidden'
  | 'version-conflict'
  | 'name-conflict'
  | 'invalid-target'
  | 'record-original'
  | 'not-found'
  | 'unauthenticated'
  | 'invalid-credentials'
  | 'too-many-attempts'
  | 'username-invalid'
  | 'username-taken'
  | 'display-name-invalid'
  | 'password-too-short'
  | 'locale-invalid'
  | 'unavailable'
  | 'unknown'

const knownCodes: readonly ApiErrorCode[] = [
  'shared-disconnected',
  'shared-path-invalid',
  'shared-permission-denied',
  'unsupported-format',
  'roster-corrupt',
  'team-exists',
  'team-not-found',
  'device-not-approved',
  'already-approved',
  'last-admin',
  'name-invalid',
  'archived',
  'project-recycled',
  'lock-busy',
  'log-corrupt',
  'field-invalid',
  'category-not-leaf',
  'category-depth',
  'category-has-tests',
  'path-invalid',
  'upload-incomplete',
  'staging-missing',
  'withdrawn',
  'recovery-failed',
  'recovery-mode',
  'version-conflict',
  'name-conflict',
  'invalid-target',
  'record-original',
  'not-found',
  'unauthenticated',
  'invalid-credentials',
  'too-many-attempts',
  'username-invalid',
  'username-taken',
  'display-name-invalid',
  'password-too-short',
  'locale-invalid',
  'unavailable',
  'unknown',
]

// `message` is the server's English diagnostic; the UI shows the localized text for `code`.
export class ApiError extends Error {
  readonly code: ApiErrorCode
  readonly status: number
  readonly field?: string

  constructor(code: ApiErrorCode, status: number, message?: string, field?: string) {
    super(message ?? code)
    this.name = 'ApiError'
    this.code = code
    this.status = status
    this.field = field
  }
}

function isKnownCode(value: unknown): value is ApiErrorCode {
  return knownCodes.includes(value as ApiErrorCode)
}

let csrfToken = ''
let unauthenticatedHandler: (() => void) | undefined

export function setCsrfToken(token: string) {
  csrfToken = token
}

// Called when the server says the session ended, so the UI can return to sign-in.
export function setUnauthenticatedHandler(handler: (() => void) | undefined) {
  unauthenticatedHandler = handler
}

export async function apiFetch<T>(path: string, init?: RequestInit): Promise<T> {
  const method = init?.method ?? 'GET'
  const headers = new Headers(init?.headers)
  if (method !== 'GET' && method !== 'HEAD') {
    headers.set('X-CSRF-TOKEN', csrfToken)
  }

  let response: Response
  try {
    response = await fetch(path, { ...init, headers })
  } catch (cause) {
    if (init?.signal?.aborted) {
      throw cause
    }
    throw new ApiError('unavailable', 0)
  }

  if (!response.ok) {
    const body = (await response.json().catch(() => null)) as {
      code?: unknown
      message?: unknown
      field?: unknown
    } | null
    const code = isKnownCode(body?.code) ? body.code : 'unknown'
    if (code === 'unauthenticated') {
      unauthenticatedHandler?.()
    }
    throw new ApiError(
      code,
      response.status,
      typeof body?.message === 'string' ? body.message : undefined,
      typeof body?.field === 'string' ? body.field : undefined,
    )
  }
  return (response.status === 204 ? undefined : await response.json()) as T
}

export function postJson<T>(path: string, body?: unknown): Promise<T> {
  return apiFetch<T>(path, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body),
  })
}

// Every change carries an operation ID, so retrying a request whose answer was lost cannot add a second item.
export function newOperationId(): string {
  const id = globalThis.crypto?.randomUUID?.() ?? `${Date.now().toString(16)}${Math.random().toString(16).slice(2)}`.padEnd(32, '0')
  return id.replaceAll('-', '').slice(0, 32)
}
