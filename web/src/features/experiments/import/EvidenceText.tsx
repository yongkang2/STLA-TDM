import { useI18n } from '../../../i18n/useI18n.ts'

// The source row color as the sheet had it; the raw description is shown because no color is given a meaning.
export function EvidenceText({ value }: { value: string | null | undefined }) {
  const { t } = useI18n()
  if (value === undefined || value === null) return null
  return <>{value.startsWith('colored:') ? t('import.evidence.colored', { color: value.slice('colored:'.length) }) : t('import.evidence.uncolored')}</>
}
