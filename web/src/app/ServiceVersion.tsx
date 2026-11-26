import { useEffect, useState } from 'react'
import { getHealth } from '../api/health.ts'

export function ServiceVersion() {
  const [text, setText] = useState('')
  const [failed, setFailed] = useState(false)

  useEffect(() => {
    const controller = new AbortController()
    getHealth(controller.signal)
      .then((health) => setText(`v${health.version}`))
      .catch(() => {
        if (!controller.signal.aborted) {
          setFailed(true)
        }
      })
    return () => controller.abort()
  }, [])

  if (failed) {
    return <p className="service-status service-status-error" role="status">无法连接本机服务</p>
  }
  return <p className="service-status">{text}</p>
}
