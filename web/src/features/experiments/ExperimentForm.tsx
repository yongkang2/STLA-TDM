import { Action } from '../../app/Action.tsx'
import { AutoComplete, Form, Input, Select } from 'antd'
import { StatusAlert as Alert } from '../../app/StatusAlert.tsx'
import { useRef, useState } from 'react'
import { FormSummary } from '../../app/FormSummary.tsx'
import { shakeInvalid } from '../../app/motion.ts'
import { SubmitButton } from '../../app/SubmitButton.tsx'
import { ApiError } from '../../api/client.ts'
import { errorMessageKey } from '../../api/errorMessages.ts'
import type { Experiment, ExperimentFields } from '../../api/experiments.ts'
import type { MemberView } from '../../api/team.ts'
import { useI18n } from '../../i18n/useI18n.ts'

interface Props {
  mode: 'create' | 'edit'
  initial?: Experiment
  /** Set when the record belongs to a named test, whose name then cannot be changed here. */
  fixedName?: string
  members: MemberView[]
  memberId?: string
  batteryOptions?: string[]
  onClose: () => void
  onDirtyChange: (dirty: boolean) => void
  onSavingChange: (saving: boolean) => void
  onSubmit: (fields: ExperimentFields) => Promise<void>
}

const fieldNames = ['name', 'testDate', 'vin', 'vehicleModel', 'executorId', 'batteryConfig', 'comment', 'dataset', 'legacyUrl'] as const

// Registration and edit form, shown inside the record drawer so the ledger stays readable beside it.
// VD-126/127: project suggestions remain optional; defaults apply only to new registrations.
export function ExperimentForm({ mode, initial, fixedName, members, memberId, batteryOptions = [], onClose, onDirtyChange, onSavingChange, onSubmit }: Props) {
  const { t } = useI18n()
  const [form] = Form.useForm<ExperimentFields>()
  const [busy, setBusy] = useState(false)
  const root = useRef<HTMLDivElement>(null)
  const [formError, setFormError] = useState<string>()
  const [summary, setSummary] = useState<string[]>([])
  const [changed, setChanged] = useState(false)
  const [batteryOpen, setBatteryOpen] = useState(false)
  const [today] = useState(() => {
    const now = new Date()
    return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`
  })
  const initialValues = {
    name: fixedName ?? initial?.name ?? '',
    testDate: initial?.testDate ?? (mode === 'create' ? today : ''),
    vin: initial?.vin ?? '',
    executorId: initial?.executorId || (mode === 'create' ? memberId : undefined),
    batteryConfig: initial?.batteryConfig ?? '',
    comment: initial?.comment ?? '',
  }

  const submit = async (values: ExperimentFields) => {
    setSummary([])
    if (busy) return
    setBusy(true)
    onSavingChange(true)
    setFormError(undefined)
    try {
      await onSubmit({ ...values, name: fixedName ?? values.name, testDate: values.testDate ?? '', vehicleModel: initial?.vehicleModel ?? '', executorId: values.executorId ?? '', dataset: initial?.dataset ?? null, legacyUrl: initial?.legacyUrl ?? null })
    } catch (error) {
      const message = t(errorMessageKey(error))
      if (error instanceof ApiError && (fieldNames as readonly string[]).includes(error.field ?? '')) {
        const field = error.field as keyof ExperimentFields
        form.setFields([{ name: field, errors: [message] }])
        form.scrollToField(field, { focus: true, block: 'nearest' })
        shakeInvalid(root.current)
      } else {
        setFormError(message)
      }
    } finally {
      setBusy(false)
      onSavingChange(false)
    }
  }

  const labels: Record<string, string> = { vin: t('ledger.col.vehicle'), name: t('ledger.col.name') }
  const required = [{ required: true, whitespace: true, message: t('ledger.required') }]

  return (
    <div ref={root}>
    <Form
      form={form}
      layout="vertical"
      requiredMark
      className="layer-form"
      aria-label={t(mode === 'create' ? 'ledger.form.registerTitle' : 'ledger.form.editTitle')}
      initialValues={initialValues}
      validateTrigger="onBlur"
      onValuesChange={(changed) => {
        // A field that already shows an error re-checks as the person types, so the message clears when the value is valid.
        for (const name of Object.keys(changed)) if (form.getFieldError(name as keyof ExperimentFields).length > 0) void form.validateFields([name as keyof ExperimentFields]).catch(() => undefined).finally(() => setSummary((names) => names.filter((n) => form.getFieldError(n as keyof ExperimentFields).length > 0)))
        const isDirty = (Object.keys(initialValues) as (keyof typeof initialValues)[])
          .some((name) => form.getFieldValue(name) !== initialValues[name])
        onDirtyChange(isDirty)
        setChanged(isDirty)
      }}
      onFinish={submit}
      onFinishFailed={({ errorFields }) => {
        setSummary(errorFields.map((field) => String(field.name[0])))
        if (errorFields.length) form.scrollToField(errorFields[0].name, { focus: true, block: 'nearest' })
        shakeInvalid(root.current)
      }}
    >
      {summary.length > 0 && <FormSummary labels={summary.map((name) => labels[name] ?? name)} />}
      {formError && <Alert type="error" showIcon title={formError} role="alert" style={{ marginBottom: 12 }} />}
      {mode === 'create' && <p className="setup-intro">{t('ledger.form.hint')}</p>}
      <Form.Item name="vin" label={t('ledger.col.vehicle')} rules={required}>
        <Input autoComplete="off" spellCheck={false} />
      </Form.Item>
      {fixedName === undefined && (
        <Form.Item name="name" label={t('ledger.col.name')} rules={required}>
          <Input autoComplete="off" />
        </Form.Item>
      )}
      <div className="form-pair">
        <Form.Item name="testDate" label={t('ledger.col.date')}>
          <Input type="date" />
        </Form.Item>
        <Form.Item name="executorId" label={t('ledger.col.executor')}>
          <Select allowClear showSearch optionFilterProp="label" options={members.filter((m) => m.enabled).map((m) => ({ value: m.memberId, label: m.displayName }))} />
        </Form.Item>
      </div>
      <Form.Item name="batteryConfig" label={t('ledger.field.battery')}>
        <AutoComplete open={batteryOpen} onFocus={() => setBatteryOpen(true)} onBlur={() => setBatteryOpen(false)} onOpenChange={setBatteryOpen} onSelect={() => setBatteryOpen(false)} options={batteryOptions.map((value) => ({ value }))} filterOption={(input, option) => (option?.value ?? '').toLocaleLowerCase().includes(input.toLocaleLowerCase())} />
      </Form.Item>
      <Form.Item name="comment" label={t('ledger.field.comment')}>
        <Input.TextArea rows={3} />
      </Form.Item>
      <div className="layer-actions">
        {mode === 'edit' && changed && (
          <Action intent="inline" className="revert-changes" disabled={busy} onClick={() => {
            form.resetFields()
            setSummary([])
            setFormError(undefined)
            setChanged(false)
            onDirtyChange(false)
          }}>{t('ledger.form.revert')}</Action>
        )}
        <Action intent="secondary" disabled={busy} onClick={onClose}>{t('common.cancel')}</Action>
        <SubmitButton type="submit" phase={busy ? 'busy' : 'idle'} label={t('ledger.save')} busyLabel={t('common.saving')} doneLabel={t('common.saved')} />
      </div>
    </Form>
    </div>
  )
}
