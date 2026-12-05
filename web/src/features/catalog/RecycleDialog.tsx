import { Alert } from 'antd'
import { useState } from 'react'
import { ApiError, newOperationId } from '../../api/client.ts'
import { errorMessageKey } from '../../api/errorMessages.ts'
import { changeRecycled, type RecycleTarget } from '../../api/recycle.ts'
import { LayerModal } from '../../app/Layers.tsx'
import type { MessageKey } from '../../i18n/messages.ts'
import { useI18n } from '../../i18n/useI18n.ts'

export function RecycleDialog({ target, onClose, onChanged }: {
  target: RecycleTarget
  onClose: () => void
  onChanged: (committed: boolean) => void
}) {
  const { t } = useI18n()
  const [operationId] = useState(newOperationId)
  const [busy, setBusy] = useState(false)
  const [failure, setFailure] = useState<MessageKey>()

  const commit = async () => {
    if (busy || failure === 'error.version-conflict') return
    setBusy(true)
    setFailure(undefined)
    try {
      await changeRecycled(target, true, operationId)
      onChanged(true)
      onClose()
    } catch (error) {
      setFailure(errorMessageKey(error))
      if (error instanceof ApiError && error.code === 'version-conflict') onChanged(false)
    } finally {
      setBusy(false)
    }
  }

  return (
    <LayerModal open title={t(target.recordId ? 'recycle.confirmRecord' : 'recycle.confirmProject')}
      okText={t('recycle.move')} cancelText={t('common.cancel')} confirmLoading={busy}
      okButtonProps={{ danger: true, disabled: failure === 'error.version-conflict' }}
      cancelButtonProps={{ autoFocus: true, disabled: busy }}
      onOk={() => void commit()} onCancel={() => { if (!busy) onClose() }}>
      <p><strong>{target.name}</strong></p>
      <p>{t(target.recordId ? 'recycle.recordHelp' : 'recycle.projectHelp')}</p>
      {failure && <Alert role="alert" type="error" showIcon title={t(failure)} />}
    </LayerModal>
  )
}
