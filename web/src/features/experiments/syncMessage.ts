import type { MessageKey } from '../../i18n/messages.ts'
import type { SyncState } from '../../api/experiments.ts'

const reasons: Record<string, MessageKey> = {
  'lock-busy': 'ledger.sync.lockBusy',
  'shared-disconnected': 'ledger.sync.disconnected',
  'version-conflict': 'ledger.sync.versionConflict',
  forbidden: 'ledger.sync.forbidden',
  archived: 'ledger.sync.archived',
}

export function syncMessageKey(state: SyncState, error: string | null): MessageKey {
  if (state === 'blocked' && error === 'project-recycled') return 'ledger.sync.projectRecycled'
  if (state !== 'blocked' && error && reasons[error]) return reasons[error]
  return `ledger.sync.${state}` as MessageKey
}
