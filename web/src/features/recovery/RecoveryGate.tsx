import { ConfigProvider, Spin } from 'antd'
import { useEffect, useState, type ReactNode } from 'react'
import { getHealth, type HealthResponse } from '../../api/health.ts'
import { useI18n } from '../../i18n/useI18n.ts'
import { RecoveryPage } from './RecoveryPage.tsx'
import { lightAntdTheme } from '../../app/theme.ts'

// Asks the local service once whether it could open its data. If not, the recovery screen replaces the program; if the
// service cannot be reached at all, the program's own screens report that.
export function RecoveryGate({ children }: { children: ReactNode }) {
  const { t } = useI18n()
  const [health, setHealth] = useState<HealthResponse | 'unknown'>()

  useEffect(() => {
    const controller = new AbortController()
    getHealth(controller.signal)
      .then(setHealth)
      .catch(() => {
        if (!controller.signal.aborted) setHealth('unknown')
      })
    return () => controller.abort()
  }, [])

  if (health === undefined) {
    return (
      <div className="screen-center">
        <Spin aria-label={t('common.loading')} />
      </div>
    )
  }
  if (health !== 'unknown' && health.recovery) return (
    <ConfigProvider theme={lightAntdTheme}>
      <div className="light-recovery">
        <RecoveryPage code={health.recovery.code} message={health.recovery.message} />
      </div>
    </ConfigProvider>
  )
  return <>{children}</>
}
