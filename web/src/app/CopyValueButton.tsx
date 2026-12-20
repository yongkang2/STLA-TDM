import { Action, type ActionProps } from './Action.tsx'
import { useI18n } from '../i18n/useI18n.ts'
import { useToast } from './useToast.ts'

const shown = 48

/** Copy button for a value people paste elsewhere (VD-103). A toast confirms the copy; the button itself does not change. */
export function CopyValueButton({ value, what, onFailure, ...rest }: Omit<ActionProps, 'intent' | 'children' | 'onClick'> & {
  value: string
  what: 'record' | 'path' | 'error'
  onFailure?: () => void
}) {
  const { t } = useI18n()
  const toast = useToast()
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(value)
    } catch {
      onFailure?.()
      toast.show(t('copy.failed'))
      return
    }
    toast.show(value.length > shown ? t('common.copied') : t('copy.copiedValue', { value }))
  }
  return (
    <Action intent="inline" size="small" className="copy-value" {...rest} aria-label={t('copy.value', { what: t(`copy.what.${what}`) })} onClick={() => void copy()}>
      {t('copy.label')}
    </Action>
  )
}
