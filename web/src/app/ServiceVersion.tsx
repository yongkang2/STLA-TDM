import { useEffect, useState } from 'react'
import { getHealth } from '../api/health.ts'
import { useI18n } from '../i18n/useI18n.ts'

export function ServiceVersion() {
  const { t } = useI18n()
  const [version, setVersion] = useState<string>()
  const [failed, setFailed] = useState(false)

  useEffect(() => {
    const controller = new AbortController()
    getHealth(controller.signal)
      .then((health) => setVersion(health.version))
      .catch(() => {
        if (!controller.signal.aborted) {
          setFailed(true)
        }
      })
    return () => controller.abort()
  }, [])

  if (failed) {
    return (
      <p className="service-status service-status-error" role="status">
        {t('health.unreachable')}
      </p>
    )
  }
  return <p className="service-status">{version ? t('health.ready', { version }) : ''}</p>
}
