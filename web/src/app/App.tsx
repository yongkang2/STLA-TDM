import { Alert, Flex, Spin, Typography } from 'antd'
import { useEffect, useState } from 'react'
import { getHealth, HttpError, type HealthResponse } from '../api/health.ts'
import { LanguageToggle } from '../i18n/LanguageToggle.tsx'
import { useI18n } from '../i18n/useI18n.ts'

type HealthFailure = { kind: 'http'; status: number } | { kind: 'unreachable' }

export function App() {
  const { t } = useI18n()
  const [health, setHealth] = useState<HealthResponse>()
  const [failure, setFailure] = useState<HealthFailure>()

  useEffect(() => {
    const controller = new AbortController()
    getHealth(controller.signal)
      .then(setHealth)
      .catch((e: unknown) => {
        if (!controller.signal.aborted) {
          setFailure(e instanceof HttpError ? { kind: 'http', status: e.status } : { kind: 'unreachable' })
        }
      })
    return () => controller.abort()
  }, [])

  return (
    <Flex vertical style={{ minHeight: '100vh' }}>
      <Flex justify="flex-end" style={{ padding: 16 }}>
        <LanguageToggle />
      </Flex>
      <Flex vertical align="center" justify="center" gap={16} flex={1}>
        <Typography.Title level={2}>{t('app.title')}</Typography.Title>
        {failure ? (
          <Alert
            type="error"
            showIcon
            title={failure.kind === 'http' ? t('health.httpError', { status: failure.status }) : t('health.unreachable')}
          />
        ) : health ? (
          <Typography.Text type="secondary">{t('health.ready', { version: health.version })}</Typography.Text>
        ) : (
          <Spin />
        )}
      </Flex>
    </Flex>
  )
}