import { Link, useNavigate } from 'react-router'
import { Action } from '../../app/Action.tsx'
import { useI18n } from '../../i18n/useI18n.ts'

export function PlannedFeaturePage({ feature }: { feature: 'board' | 'reports' }) {
  const { t } = useI18n()
  const navigate = useNavigate()
  const titleKey = feature === 'board' ? 'planned.boardTitle' : 'planned.reportsTitle'
  const bodyKey = feature === 'board' ? 'planned.boardBody' : 'planned.reportsBody'

  return (
    <section className="planned-feature">
      <div className="planned-feature-card">
        <span className="planned-feature-badge">{t('planned.badge')}</span>
        <h1>{t(titleKey)}</h1>
        <p>{t(bodyKey)}</p>
        <div className="planned-feature-actions">
          <Action intent="secondary" onClick={() => void navigate(-1)}>
            {t('common.back')}
          </Action>
          <Link className="planned-feature-back" to="/overview">
            {t('planned.backToOverview')}
          </Link>
        </div>
      </div>
    </section>
  )
}
