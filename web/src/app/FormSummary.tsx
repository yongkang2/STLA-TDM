import { StatusIcon } from './StatusAlert.tsx'
import { useI18n } from '../i18n/useI18n.ts'

// Submitting a form with errors lists what needs changing next to the first invalid field (VD-059).
export function FormSummary({ labels }: { labels: string[] }) {
  const { t } = useI18n()
  if (labels.length === 0) return null
  return (
    <p className="form-summary" role="alert">
      <StatusIcon type="error" />
      {t(labels.length === 1 ? 'form.singleError' : 'form.summary', { count: labels.length, fields: labels.join(t('form.fieldSeparator')) })}
    </p>
  )
}
