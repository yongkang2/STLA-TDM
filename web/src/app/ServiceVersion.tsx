import { useEffect, useState } from 'react'
import { apiFetch } from '../api/client.ts'
import { useWorkspace } from '../features/workspace/useWorkspace.ts'
import { getHealth } from '../api/health.ts'
import { useI18n } from '../i18n/useI18n.ts'

export function ServiceVersion() {
  const { t } = useI18n()
  const [version, setVersion] = useState<string>()
  const { state } = useWorkspace()
  const workspace = state.status === 'ready' ? state.workspace : undefined
  const connected = workspace?.state === 'connected' || workspace?.state === 'readOnly'
  const sharedPath = workspace?.sharedPath
  const [notice, setNotice] = useState<{ version: string; share: string }>()
  useEffect(() => {
    if (!connected || !sharedPath) return
    const controller = new AbortController()
    apiFetch<{ version: string } | undefined>('/api/workspace/release', { signal: controller.signal })
      .then((release) => {
        if (!controller.signal.aborted) setNotice(release ? { version: release.version, share: sharedPath } : undefined)
      })
      .catch(() => undefined)
    return () => controller.abort()
  }, [connected, sharedPath])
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
  return (
    <>
      <p className="service-status">{version ? t('health.ready', { version }) : ''}</p>
      {connected && notice?.share === sharedPath && notice && (
        <p className="service-status" role="status">{t('health.update', { version: notice.version })}</p>
      )}
    </>
  )
}
