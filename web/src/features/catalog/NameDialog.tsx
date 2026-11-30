import { Alert, Form, Input } from 'antd'
import { useState } from 'react'
import { ApiError } from '../../api/client.ts'
import { errorMessageKey } from '../../api/errorMessages.ts'
import { LayerModal } from '../../app/Layers.tsx'
import type { MessageKey } from '../../i18n/messages.ts'
import { useI18n } from '../../i18n/useI18n.ts'

export interface NameDialogSpec {
  title: MessageKey
  okText: MessageKey
  initial?: string
  note?: MessageKey
  submit: (name: string) => Promise<void>
}

// One-field dialog used to name or rename a vehicle, category, or folder.
export function NameDialog({ spec, onClose }: { spec: NameDialogSpec | null; onClose: () => void }) {
  const { t } = useI18n()
  const [name, setName] = useState(spec?.initial ?? '')
  const [busy, setBusy] = useState(false)
  const [fieldError, setFieldError] = useState<string>()
  const [formError, setFormError] = useState<string>()
  // A new request starts from its own initial name. The last request stays on screen while the dialog animates out.
  const [view, setView] = useState(spec)
  if (spec && spec !== view) {
    setView(spec)
    setName(spec.initial ?? '')
    setFieldError(undefined)
    setFormError(undefined)
  }

  const submit = async () => {
    if (!spec || busy) return
    if (!name.trim()) {
      setFieldError(t('catalog.nameRequired'))
      return
    }
    setBusy(true)
    setFieldError(undefined)
    setFormError(undefined)
    try {
      await spec.submit(name.trim())
      onClose()
    } catch (error) {
      const message = t(errorMessageKey(error))
      if (error instanceof ApiError && error.field === 'name') setFieldError(message)
      else if (error instanceof ApiError && error.code === 'name-conflict') setFieldError(message)
      else setFormError(message)
    } finally {
      setBusy(false)
    }
  }

  return (
    <LayerModal
      open={spec !== null}
      title={view ? t(view.title) : ''}
      okText={view ? t(view.okText) : ''}
      cancelText={t('common.cancel')}
      confirmLoading={busy}
      onOk={() => void submit()}
      onCancel={onClose}
      destroyOnHidden
    >
      {formError && <Alert type="error" showIcon title={formError} role="alert" style={{ marginBottom: 12 }} />}
      <Form layout="vertical" onFinish={() => void submit()}>
        <Form.Item
          label={t('catalog.name')}
          htmlFor="catalog-name"
          validateStatus={fieldError ? 'error' : undefined}
          help={fieldError ?? t('catalog.nameHelp')}
        >
          <Input id="catalog-name" value={name} autoComplete="off" spellCheck={false} onChange={(event) => setName(event.target.value)} />
        </Form.Item>
      </Form>
      {view?.note && <p className="setup-intro">{t(view.note)}</p>}
    </LayerModal>
  )
}
