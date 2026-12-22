import { serverErrorCodes } from './errorCodes.generated.ts'

export type ApiErrorCode = (typeof serverErrorCodes)[number] | 'unknown' | 'unavailable'
const knownCodes = new Set<string>(serverErrorCodes)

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
  return typeof value === 'string' && knownCodes.has(value)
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

export function apiFetch<T>(path: string, init?: RequestInit): Promise<T> {
  return request(path, init, response => response.status === 204 ? undefined as T : response.json() as Promise<T>)
}

export function apiResponse(path: string, init?: RequestInit): Promise<Response> {
  return request(path, init, response => response)
}

async function request<T>(path: string, init: RequestInit | undefined, parse: (response: Response) => T | Promise<T>): Promise<T> {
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
  return parse(response)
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
