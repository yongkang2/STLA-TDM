import { Button } from 'antd'
import { useI18n } from './useI18n.ts'

export function LanguageToggle() {
  const { locale, setLocale, t } = useI18n()
  const target = locale === 'zh-CN' ? 'en-US' : 'zh-CN'
  const label = t('locale.switch', { target: target === 'en-US' ? 'English' : '中文' })

  return (
    <Button autoInsertSpace={false} aria-label={label} title={label} onClick={() => setLocale(target)}>
      <span lang={target}>{t('locale.target')}</span>
    </Button>
  )
}
