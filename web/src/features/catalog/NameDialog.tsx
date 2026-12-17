import { Form, Input, Tooltip } from 'antd'
import { StatusAlert as Alert } from '../../app/StatusAlert.tsx'
import { useEffect, useId, useRef, useState, type ComponentRef } from 'react'
import type { ProjectDetails } from '../../api/catalog.ts'
import { ApiError } from '../../api/client.ts'
import { errorMessageKey } from '../../api/errorMessages.ts'
import { FormSummary } from '../../app/FormSummary.tsx'
import { LayerModal } from '../../app/Layers.tsx'
import { shake } from '../../app/motion.ts'
import type { MessageKey } from '../../i18n/messages.ts'
import { useI18n } from '../../i18n/useI18n.ts'
import { ProjectIcon } from './ProjectIcon.tsx'
import { projectIconId, projectIconIds } from './projectIcons.ts'

interface NameDialogBase {
  title: MessageKey
  okText: MessageKey
  initial?: string
  note?: MessageKey
  nameHelp?: MessageKey
  conflictMessage?: MessageKey
}

export type NameDialogSpec = NameDialogBase & (
  | { project?: undefined; submit: (name: string) => Promise<void> }
  | { project: Partial<ProjectDetails>; submit: (name: string, details: ProjectDetails) => Promise<void> }
)

// Catalog naming dialog. Projects use the same form for creation and editing.
export function NameDialog({ spec, onClose }: { spec: NameDialogSpec | null; onClose: () => void }) {
  const { t } = useI18n()
  const nameId = useId()
  const descriptionId = useId()
  const iconGroup = useId()
  const nameInput = useRef<ComponentRef<typeof Input>>(null)
  const [name, setName] = useState(spec?.initial ?? '')
  const [description, setDescription] = useState(spec?.project?.description ?? '')
  const [icon, setIcon] = useState(projectIconId(spec?.project?.icon))
  const [busy, setBusy] = useState(false)
  const [fieldError, setFieldError] = useState<MessageKey>()
  const [formError, setFormError] = useState<MessageKey>()
  const [summary, setSummary] = useState(false)
  useEffect(() => {
    if (fieldError) shake(nameInput.current?.input ?? null)
  }, [fieldError])
  // A new request starts from its own initial name. The last request stays on screen while the dialog animates out.
  const [view, setView] = useState(spec)
  if (spec && spec !== view) {
    setView(spec)
    setName(spec.initial ?? '')
    setDescription(spec.project?.description ?? '')
    setIcon(projectIconId(spec.project?.icon))
    setFieldError(undefined)
    setFormError(undefined)
    setSummary(false)
  }

  const submit = async () => {
    if (!spec || busy) return
    if (!name.trim()) {
      setFieldError('catalog.nameRequired')
      setSummary(true)
      nameInput.current?.focus()
      return
    }
    setBusy(true)
    setSummary(false)
    setFieldError(undefined)
    setFormError(undefined)
    try {
      if (spec.project) await spec.submit(name.trim(), { description: description.trim() || null, icon })
      else await spec.submit(name.trim())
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
      okButtonProps={{ className: 'name-submit' }}
      onOk={() => void submit()}
      onCancel={() => { if (!busy) onClose() }}
      afterOpenChange={(open) => { if (open) nameInput.current?.focus({ cursor: 'all' }) }}
      destroyOnHidden
    >
      {summary && fieldError === 'catalog.nameRequired' && <FormSummary labels={[t('catalog.name')]} />}
      {formError && <Alert type="error" showIcon title={t(formError)} role="alert" style={{ marginBottom: 12 }} />}
      <Form layout="vertical" onFinish={() => void submit()} aria-busy={busy}>
        <Form.Item
          label={t('catalog.name')}
          htmlFor={nameId}
          validateStatus={fieldError ? 'error' : undefined}
          help={<span id={nameId + '-help'} aria-live="polite">{t(fieldError ?? view?.nameHelp ?? 'catalog.nameHelp')}</span>}
        >
          <Input ref={nameInput} id={nameId} value={name} aria-invalid={Boolean(fieldError)} aria-describedby={nameId + '-help'}
            readOnly={busy} autoComplete="off" spellCheck={false} onChange={(event) => { setName(event.target.value); if (fieldError) setFieldError(event.target.value.trim() ? undefined : 'catalog.nameRequired') }}
            onBlur={(event) => { if (!name.trim() && !busy && !event.relatedTarget?.closest('.name-submit')) setFieldError('catalog.nameRequired') }} />
        </Form.Item>
        {view?.project && (
          <>
            <Form.Item label={t('project.descriptionOptional')} htmlFor={descriptionId}>
              <Input.TextArea id={descriptionId} rows={3} value={description} readOnly={busy}
                onChange={(event) => setDescription(event.target.value)} />
            </Form.Item>
            <fieldset className="project-icon-picker" disabled={busy}>
              <legend>{t('project.icon')}</legend>
              <div className="project-icon-grid">
                {projectIconIds.map((id) => (
                  <Tooltip key={id} title={view.title === 'project.edit' ? t(`project.icons.${id}`) : undefined} trigger={['hover', 'focus']}>
                    <label>
                      <input type="radio" name={iconGroup} value={id} checked={id === icon}
                        aria-label={t(`project.icons.${id}`)} onChange={() => setIcon(id)} />
                      <ProjectIcon icon={id} />
                      {id === icon && (
                        <svg className="project-icon-check" aria-hidden="true" viewBox="0 0 12 12" fill="none" stroke="currentColor" strokeWidth="1.65">
                          <path d="m2.5 6 2.2 2.2 4.6-4.6" />
                        </svg>
                      )}
                    </label>
                  </Tooltip>
                ))}
              </div>
            </fieldset>
          </>
        )}
      </Form>
      {view?.note && <p className="setup-intro">{t(view.note)}</p>}
    </LayerModal>
  )
}
