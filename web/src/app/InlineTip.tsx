import { useI18n } from '../i18n/useI18n.ts'
import type { MessageKey } from '../i18n/messages.ts'
import { markTipRead, useReadTips, type TipId } from './preferences.ts'

export const tipText: Record<TipId, { title: MessageKey; body: MessageKey }> = {
  drop: { title: 'tips.drop.title', body: 'tips.drop.body' },
  reorder: { title: 'tips.reorder.title', body: 'tips.reorder.body' },
  multiselect: { title: 'tips.multiselect.title', body: 'tips.multiselect.body' },
}

// One inline tip (VD-079): shown until it is dismissed or the feature is used, then never again.
export function InlineTip({ id }: { id: TipId }) {
  const { t } = useI18n()
  const read = useReadTips()
  if (read.includes(id)) return null
  return (
    <div className="inline-tip" role="note" data-tip={id}>
      <p>{t(tipText[id].body)}</p>
      <button type="button" className="glass-button" onClick={() => markTipRead(id)}>{t('tips.gotIt')}</button>
    </div>
  )
}
