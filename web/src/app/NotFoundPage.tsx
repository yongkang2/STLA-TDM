import { Empty } from 'antd'
import { useI18n } from '../i18n/useI18n.ts'

export function NotFoundPage() {
  const { t } = useI18n()

  return (
    <section>
      <h1>{t('page.notFound')}</h1>
      <Empty description={t('page.notFoundBody')} />
    </section>
  )
}
