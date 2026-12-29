import { Action } from '../../app/Action.tsx'
import { StatusAlert as Alert } from '../../app/StatusAlert.tsx'
import { useId, useState } from 'react'
import { ApiError, newOperationId } from '../../api/client.ts'
import { errorMessageKey } from '../../api/errorMessages.ts'
import { changeRecycled, type RecycleTarget } from '../../api/recycle.ts'
import { LayerModal } from '../../app/Layers.tsx'
import type { MessageKey } from '../../i18n/messages.ts'
import { useI18n } from '../../i18n/useI18n.ts'

export function RecycleDialog({ target, onClose, afterClose, onChanged, inline = false, open = true }: {
  target: RecycleTarget
  onClose: () => void
  afterClose?: () => void
  onChanged: (committed: boolean) => void
  inline?: boolean
  open?: boolean
}) {
  const { t } = useI18n()
  const [operationId] = useState(newOperationId)
  const [busy, setBusy] = useState(false)
  const [failure, setFailure] = useState<MessageKey>()
  const headingId = useId()

  const commit = async () => {
    if (!open || busy || failure === 'error.version-conflict') return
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

  const title = t(target.recordId ? 'recycle.confirmRecord' : 'recycle.confirmProject')
  const cancel = () => { if (!busy) onClose() }
  const details = <>
    <p><strong>{target.name}</strong></p>
    <p>{t(target.recordId ? 'recycle.recordHelp' : 'recycle.projectHelp')}</p>
    {failure && <Alert role="alert" type="error" showIcon title={t(failure)} />}
  </>
  if (inline) return (
    <section aria-labelledby={headingId} onKeyDown={(event) => {
      if (event.key !== 'Escape') return
      event.stopPropagation()
      cancel()
    }}>
      <h2 id={headingId}>{title}</h2>
      {details}
      <div className="layer-actions">
        <Action intent="secondary" autoFocus disabled={busy} onClick={cancel}>{t('common.cancel')}</Action>
        <Action intent="destructive" loading={busy} disabled={failure === 'error.version-conflict'} onClick={() => void commit()}>{t('recycle.move')}</Action>
      </div>
    </section>
  )
  return (
    <LayerModal open={open} title={title} afterClose={afterClose}
      okText={t('recycle.move')} cancelText={t('common.cancel')} confirmLoading={busy}
      okButtonProps={{ danger: true, disabled: failure === 'error.version-conflict' }}
      cancelButtonProps={{ autoFocus: true, disabled: busy }}
      onOk={() => void commit()} onCancel={cancel}>
      {details}
    </LayerModal>
  )
}
