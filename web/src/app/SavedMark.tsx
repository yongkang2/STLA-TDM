import { useI18n } from '../i18n/useI18n.ts'
import { useTransient } from './useTransient.ts'

export const savedMarkMs = 1400

/** Inline "saved" confirmation (VD-022): a check mark and text that fade away; nothing else on the row changes. */
export function SavedMark({ token }: { token: number }) {
  const { t } = useI18n()
  const visible = useTransient(token, savedMarkMs)
  return (
    <span className="saved-mark-region" role="status">
      {visible && (
        <span className="saved-mark">
          <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.65" strokeLinecap="round" strokeLinejoin="round"><path d="m5 12.5 4.5 4.5L19 7.5" /></svg>
          {t('common.saved')}
        </span>
      )}
    </span>
  )
}
