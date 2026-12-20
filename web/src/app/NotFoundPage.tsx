import { Link } from 'react-router'
import { useI18n } from '../i18n/useI18n.ts'

export function NotFoundPage() {
  const { t } = useI18n()

  return (
    <section className="missing-page">
      <h1>{t('page.notFound')}</h1>
      <p>{t('page.notFoundBody')}</p>
      <Link className="return-overview" to="/overview" replace>{t('nav.overview')}</Link>
    </section>
  )
}
