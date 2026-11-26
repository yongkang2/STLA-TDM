import { apiFetch, postJson } from './client.ts'

export interface RecoveryCandidate {
  path: string
  bound: boolean
  requested: boolean
  product: string | null
  windowsSid: string | null
  profileId: string | null
  schemaVersion: number | null
  accounts: string[]
  lastWrite: string
  usableHere: boolean
  problem: string | null
}

export interface RecoveryBackup {
  directory: string
  path: string
  schemaVersion: number | null
  bytes: number
  modified: string
  valid: boolean
}

export interface RecoveryInfo {
  code: string
  message: string
  profileDir: string
  boundDataDir: string | null
  requestedDataDir: string | null
  windowsSid: string
  latestSchema: number
  candidates: RecoveryCandidate[]
  backups: RecoveryBackup[]
}

export interface RecoveryStepResult {
  message: string
  dataDir: string
  restartRequired: boolean
}

export const getRecovery = () => apiFetch<RecoveryInfo>('/api/recovery')

export const chooseDirectory = (path: string) => postJson<RecoveryStepResult>('/api/recovery/use-directory', { path })

export const restoreBackup = (dataDir: string) => postJson<RecoveryStepResult>('/api/recovery/restore-backup', { dataDir })

export const startNewDevice = () => postJson<RecoveryStepResult>('/api/recovery/start-new', {})

export const migrateCopy = (target: string) => postJson<RecoveryStepResult>('/api/recovery/migrate-copy', { target })
