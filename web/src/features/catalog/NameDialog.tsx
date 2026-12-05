import { Alert, Form, Input } from 'antd'
import { useId, useRef, useState, type ComponentRef } from 'react'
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
  nameHelp?: MessageKey
  projectDescription?: boolean
  conflictMessage?: MessageKey
  submit: (name: string, description?: string) => Promise<void>
}

// Catalog naming dialog, with a description field on project creation.
export function NameDialog({ spec, onClose }: { spec: NameDialogSpec | null; onClose: () => void }) {
  const { t } = useI18n()
  const nameId = useId()
  const descriptionId = useId()
  const nameInput = useRef<ComponentRef<typeof Input>>(null)
  const [name, setName] = useState(spec?.initial ?? '')
  const [description, setDescription] = useState('')
  const [busy, setBusy] = useState(false)
  const [fieldError, setFieldError] = useState<MessageKey>()
  const [formError, setFormError] = useState<MessageKey>()
  // A new request starts from its own initial name. The last request stays on screen while the dialog animates out.
  const [view, setView] = useState(spec)
  if (spec && spec !== view) {
    setView(spec)
    setName(spec.initial ?? '')
    setDescription('')
    setFieldError(undefined)
    setFormError(undefined)
  }

  const submit = async () => {
    if (!spec || busy) return
    if (!name.trim()) {
      setFieldError('catalog.nameRequired')
      nameInput.current?.focus()
      return
    }
    setBusy(true)
    setFieldError(undefined)
    setFormError(undefined)
    try {
      await spec.submit(name.trim(), spec.projectDescription ? description.trim() || undefined : undefined)
      onClose()
    } catch (error) {
      if (error instanceof ApiError && (error.field === 'name' || error.code === 'name-conflict')) {
        setFieldError(errorMessageKey(error))
        nameInput.current?.focus()
      } else if (error instanceof ApiError && error.code === 'version-conflict' && spec.conflictMessage) {
        setFormError(spec.conflictMessage)
      } else {
        setFormError(errorMessageKey(error))
      }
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
      onCancel={() => { if (!busy) onClose() }}
      afterOpenChange={(open) => { if (open) nameInput.current?.focus({ cursor: 'all' }) }}
      destroyOnHidden
    >
      {formError && <Alert type="error" showIcon title={t(formError)} role="alert" style={{ marginBottom: 12 }} />}
      <Form layout="vertical" onFinish={() => void submit()} aria-busy={busy}>
        <Form.Item
          label={t('catalog.name')}
          htmlFor={nameId}
          validateStatus={fieldError ? 'error' : undefined}
          help={<span id={nameId + '-help'} aria-live="polite">{t(fieldError ?? view?.nameHelp ?? 'catalog.nameHelp')}</span>}
        >
          <Input ref={nameInput} id={nameId} value={name} aria-invalid={Boolean(fieldError)} aria-describedby={nameId + '-help'}
            readOnly={busy} autoComplete="off" spellCheck={false} onChange={(event) => { setName(event.target.value); setFieldError(undefined) }} />
        </Form.Item>
        {view?.projectDescription && (
          <Form.Item label={t('project.descriptionOptional')} htmlFor={descriptionId}>
            <Input.TextArea id={descriptionId} rows={3} value={description} readOnly={busy}
              onChange={(event) => setDescription(event.target.value)} />
          </Form.Item>
        )}
      </Form>
      {view?.note && <p className="setup-intro">{t(view.note)}</p>}
    </LayerModal>
  )
}
