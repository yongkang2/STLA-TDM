import { Action } from './Action.tsx'
import { useI18n } from '../i18n/useI18n.ts'
import { tipText } from './tipText.ts'
import { markTipRead, useReadTips, type TipId } from './preferences.ts'

// One inline tip (VD-079): shown until it is dismissed or the feature is used, then never again.
export function InlineTip({ id }: { id: TipId }) {
  const { t } = useI18n()
  const read = useReadTips()
  if (read.includes(id)) return null
  return (
    <div className="inline-tip" role="note" data-tip={id}>
      <p>{t(tipText[id].body)}</p>
      <Action intent="utility" onClick={() => markTipRead(id)}>{t('tips.gotIt')}</Action>
    </div>
  )
}
