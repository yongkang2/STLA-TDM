import { Action } from '../app/Action.tsx'
import { useI18n } from './useI18n.ts'

export function LanguageToggle() {
  const { locale, setLocale, t } = useI18n()
  const target = locale === 'zh-CN' ? 'en-US' : 'zh-CN'
  const label = t('locale.switch', { target: target === 'en-US' ? 'English' : '中文' })

  return (
    <Action intent="utility" className="workspace-language"
      aria-label={label}
      title={label}
      onClick={() => setLocale(target)}
    >
      <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.65">
        <circle cx="12" cy="12" r="8.5" /><ellipse cx="12" cy="12" rx="3.5" ry="8.5" />
        <path d="M3.5 12h17" />
      </svg>
      <span lang={target}>{t('locale.target')}</span>
    </Action>
  )
}
