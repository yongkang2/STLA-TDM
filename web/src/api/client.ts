export type ApiErrorCode =
  | 'shared-disconnected'
  | 'forbidden'
  | 'version-conflict'
  | 'name-conflict'
  | 'not-found'
  | 'unavailable'
  | 'unknown'

const messages: Record<ApiErrorCode, string> = {
  'shared-disconnected': '共享盘未连接。本机已保存的内容会在连接恢复后同步。',
  forbidden: '没有权限执行此操作。',
  'version-conflict': '记录已被他人更新。请对照已发布的值后再提交。',
  'name-conflict': '同一位置已有同名项。请改名或取消。',
  'not-found': '找不到请求的内容。',
  unavailable: '无法连接本机服务。请确认 STLA-TDM 仍在运行。',
  unknown: '操作未能完成，请重试。',
}

export class ApiError extends Error {
  readonly code: ApiErrorCode
  readonly status: number

  constructor(code: ApiErrorCode, status: number, message?: string) {
    super(message ?? messages[code])
    this.name = 'ApiError'
    this.code = code
    this.status = status
  }
}

function isKnownCode(value: unknown): value is ApiErrorCode {
  return typeof value === 'string' && value in messages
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
