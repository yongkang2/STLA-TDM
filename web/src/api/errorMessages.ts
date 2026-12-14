import type { MessageKey } from '../i18n/messages.ts'
import { ApiError } from './client.ts'

export function errorMessageKey(error: unknown): MessageKey {
  return `error.${error instanceof ApiError ? error.code : 'unknown'}`
}
