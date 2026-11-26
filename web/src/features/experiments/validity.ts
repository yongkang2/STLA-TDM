import type { Validity } from '../../api/experiments.ts'
import type { MessageKey } from '../../i18n/messages.ts'

export const validityText: Record<Validity, MessageKey> = {
  pending: 'ledger.validity.pending',
  valid: 'ledger.validity.valid',
  invalid: 'ledger.validity.invalid',
}
