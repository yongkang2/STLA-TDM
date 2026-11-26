export type ApiErrorCode =
  | 'shared-disconnected'
  | 'forbidden'
  | 'version-conflict'
  | 'name-conflict'
  | 'not-found'
  | 'unavailable'
  | 'unknown'

const knownCodes: readonly ApiErrorCode[] = [
  'shared-disconnected',
  'forbidden',
  'version-conflict',
  'name-conflict',
  'not-found',
  'unavailable',
  'unknown',
]

// `message` is the server's English diagnostic; the UI shows the localized text for `code`.
export class ApiError extends Error {
  readonly code: ApiErrorCode
  readonly status: number

  constructor(code: ApiErrorCode, status: number, message?: string) {
    super(message ?? code)
    this.name = 'ApiError'
    this.code = code
    this.status = status
  }
}

function isKnownCode(value: unknown): value is ApiErrorCode {
  return knownCodes.includes(value as ApiErrorCode)
}

export async function apiFetch<T>(path: string, init?: RequestInit): Promise<T> {
  let response: Response
  try {
    response = await fetch(path, init)
  } catch (cause) {
    if (init?.signal?.aborted) {
      throw cause
    }
    throw new ApiError('unavailable', 0)
  }

  if (!response.ok) {
    const body = (await response.json().catch(() => null)) as { code?: unknown; message?: unknown } | null
    const code = isKnownCode(body?.code) ? body.code : 'unknown'
    const message = typeof body?.message === 'string' ? body.message : undefined
    throw new ApiError(code, response.status, message)
  }
  return (await response.json()) as T
}
