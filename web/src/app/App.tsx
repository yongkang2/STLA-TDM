import { Alert, Flex, Spin, Typography } from 'antd'
import { useEffect, useState } from 'react'
import { getHealth, type HealthResponse } from '../api/health.ts'

export function App() {
  const [health, setHealth] = useState<HealthResponse>()
  const [error, setError] = useState<string>()

  useEffect(() => {
    const controller = new AbortController()
    getHealth(controller.signal)
      .then(setHealth)
      .catch((e: unknown) => {
        if (!controller.signal.aborted) {
          setError(e instanceof Error ? e.message : '无法连接本机服务')
        }
      })
    return () => controller.abort()
  }, [])

  return (
    <Flex vertical align="center" justify="center" gap={16} style={{ minHeight: '100vh' }}>
      <Typography.Title level={2}>STLA-TDM</Typography.Title>
      {error ? (
        <Alert type="error" showIcon title={error} />
      ) : health ? (
        <Typography.Text type="secondary">本机服务已就绪 · v{health.version}</Typography.Text>
      ) : (
        <Spin />
      )}
    </Flex>
  )
}
