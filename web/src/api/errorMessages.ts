import type { MessageKey } from '../i18n/messages.ts'
import { ApiError, type ApiErrorCode } from './client.ts'

// Typed so that a missing locale key is a compile error.
const errorKeys: Record<ApiErrorCode, MessageKey> = {
  'shared-disconnected': 'error.shared-disconnected',
  'shared-path-invalid': 'error.shared-path-invalid',
  'shared-permission-denied': 'error.shared-permission-denied',
  'unsupported-format': 'error.unsupported-format',
  'roster-corrupt': 'error.roster-corrupt',
  'team-exists': 'error.team-exists',
  'team-not-found': 'error.team-not-found',
  'device-not-approved': 'error.device-not-approved',
  'already-approved': 'error.already-approved',
  'last-admin': 'error.last-admin',
  'name-invalid': 'error.name-invalid',
  archived: 'error.archived',
  'project-recycled': 'error.project-recycled',
  'lock-busy': 'error.lock-busy',
  'log-corrupt': 'error.log-corrupt',
  'field-invalid': 'error.field-invalid',
  'category-not-leaf': 'error.category-not-leaf',
  'category-depth': 'error.category-depth',
  'category-has-tests': 'error.category-has-tests',
  'path-invalid': 'error.path-invalid',
  'upload-incomplete': 'error.upload-incomplete',
  'staging-missing': 'error.staging-missing',
  withdrawn: 'error.withdrawn',
  'recovery-failed': 'error.recovery-failed',
  'recovery-mode': 'error.recovery-mode',
  forbidden: 'error.forbidden',
  'version-conflict': 'error.version-conflict',
  'name-conflict': 'error.name-conflict',
  'invalid-target': 'error.invalid-target',
  'record-original': 'error.record-original',
  'not-found': 'error.not-found',
  unauthenticated: 'error.unauthenticated',
  'invalid-credentials': 'error.invalid-credentials',
  'too-many-attempts': 'error.too-many-attempts',
  'username-invalid': 'error.username-invalid',
  'username-taken': 'error.username-taken',
  'display-name-invalid': 'error.display-name-invalid',
  'password-too-short': 'error.password-too-short',
  'locale-invalid': 'error.locale-invalid',
  unavailable: 'error.unavailable',
  unknown: 'error.unknown',
}

export function errorMessageKey(error: unknown): MessageKey {
  return errorKeys[error instanceof ApiError ? error.code : 'unknown']
}
