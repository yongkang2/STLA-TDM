import type { MessageKey } from '../i18n/messages.ts'
import { ApiError, type ApiErrorCode } from './client.ts'

// Typed so that a missing locale key is a compile error.
const errorKeys: Record<ApiErrorCode, MessageKey> = {
  'shared-disconnected': 'error.shared-disconnected',
  forbidden: 'error.forbidden',
  'version-conflict': 'error.version-conflict',
  'name-conflict': 'error.name-conflict',
  'not-found': 'error.not-found',
  unavailable: 'error.unavailable',
  unknown: 'error.unknown',
}

export function errorMessageKey(error: unknown): MessageKey {
  return errorKeys[error instanceof ApiError ? error.code : 'unknown']
}
