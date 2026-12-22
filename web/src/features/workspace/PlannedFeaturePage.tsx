import { Link } from 'react-router'
import { useI18n } from '../../i18n/useI18n.ts'

export function PlannedFeaturePage({ feature }: { feature: 'board' | 'reports' }) {
  const { t } = useI18n()
  const titleKey = feature === 'board' ? 'planned.boardTitle' : 'planned.reportsTitle'
  const bodyKey = feature === 'board' ? 'planned.boardBody' : 'planned.reportsBody'

  return (
    <section className="planned-feature">
      <div className="planned-feature-card">
        <span className="planned-feature-badge">{t('planned.badge')}</span>
        <h1>{t(titleKey)}</h1>
        <p>{t(bodyKey)}</p>
        <Link className="planned-feature-back" to="/overview">
          {t('planned.backToOverview')}
        </Link>
      </div>
    </section>
  )
}
