import { ConfigProvider } from 'antd'
import { LoadingSkeleton } from '../../app/LoadingSkeleton.tsx'
import { StartupScreen } from '../../app/StartupScreen.tsx'
import { lazy, Suspense, useEffect, useState, type ReactNode } from 'react'
import { getHealth, type HealthResponse } from '../../api/health.ts'
import { lightAntdTheme } from '../../app/theme.ts'

const RecoveryPage = lazy(() => import('./RecoveryPage.tsx').then((module) => ({ default: module.RecoveryPage })))

// Asks the local service once whether it could open its data. If not, the recovery screen replaces the program; if the
// service cannot be reached at all, the program's own screens report that.
export function RecoveryGate({ children }: { children: ReactNode }) {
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
    return <StartupScreen stage="connecting" />
  }
  if (health !== 'unknown' && health.recovery) return (
    <ConfigProvider theme={lightAntdTheme}>
      <div className="light-recovery">
        <Suspense fallback={<LoadingSkeleton />}>
          <RecoveryPage code={health.recovery.code} message={health.recovery.message} />
        </Suspense>
      </div>
    </ConfigProvider>
  )
  return <>{children}</>
}
