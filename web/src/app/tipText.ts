import type { MessageKey } from '../i18n/messages.ts'
import type { TipId } from './preferences.ts'

export const tipText: Record<TipId, { title: MessageKey; body: MessageKey }> = {
  drop: { title: 'tips.drop.title', body: 'tips.drop.body' },
  reorder: { title: 'tips.reorder.title', body: 'tips.reorder.body' },
  multiselect: { title: 'tips.multiselect.title', body: 'tips.multiselect.body' },
}
