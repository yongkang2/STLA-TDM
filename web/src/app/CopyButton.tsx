import { Button, type ButtonProps } from 'antd'
import { useEffect, useRef, useState } from 'react'
import { useI18n } from '../i18n/useI18n.ts'

export const copiedMs = 1200

/** Copy button (VD-033): the label cross-fades to a check mark and returns after about 1.2 s. */
export function CopyButton({ label, getText, onFailure, ...rest }: Omit<ButtonProps, 'children' | 'onClick'> & {
  label: string
  getText: () => string
  onFailure?: () => void
}) {
  const { t } = useI18n()
  const [copied, setCopied] = useState(false)
  const timer = useRef<number>(undefined)
  useEffect(() => () => window.clearTimeout(timer.current), [])
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(getText())
    } catch {
      onFailure?.()
      return
    }
    setCopied(true)
    window.clearTimeout(timer.current)
    timer.current = window.setTimeout(() => setCopied(false), copiedMs)
  }
  return (
    <Button {...rest} className={['copy-button', rest.className].filter(Boolean).join(' ')} data-copied={copied || undefined} onClick={() => void copy()}>
      <span className="copy-label" data-for="idle">{label}</span>
      <span className="copy-label" data-for="copied" aria-hidden="true">
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.65" strokeLinecap="round" strokeLinejoin="round"><path d="m5 12.5 4.5 4.5L19 7.5" /></svg>
        {t('common.copied')}
      </span>
      <span className="sr-only" role="status">{copied ? t('common.copied') : ''}</span>
    </Button>
  )
}
