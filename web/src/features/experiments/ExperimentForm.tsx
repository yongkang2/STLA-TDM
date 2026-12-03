import { Alert, Button, Form, Input, Select } from 'antd'
import { useState } from 'react'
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
  onClose: () => void
  onSubmit: (fields: ExperimentFields) => Promise<void>
}

const fieldNames = ['name', 'testDate', 'vin', 'vehicleModel', 'executorId', 'batteryConfig', 'comment', 'dataset', 'legacyUrl'] as const

// Registration and edit form, shown inside the record drawer so the ledger stays readable beside it.
// Only the vehicle identifier and test name are required; nothing else is filled in on the person's behalf.
export function ExperimentForm({ mode, initial, fixedName, members, onClose, onSubmit }: Props) {
  const { t } = useI18n()
  const [form] = Form.useForm<ExperimentFields>()
  const [busy, setBusy] = useState(false)
  const [formError, setFormError] = useState<string>()

  const submit = async () => {
    const values = await form.validateFields().catch(() => undefined)
    if (!values || busy) return
    setBusy(true)
    setFormError(undefined)
    try {
      await onSubmit({ ...values, name: fixedName ?? values.name, testDate: values.testDate ?? '', vehicleModel: values.vehicleModel ?? '', executorId: values.executorId ?? '' })
    } catch (error) {
      const message = t(errorMessageKey(error))
      if (error instanceof ApiError && (fieldNames as readonly string[]).includes(error.field ?? '')) {
        form.setFields([{ name: error.field as keyof ExperimentFields, errors: [message] }])
      } else {
        setFormError(message)
      }
    } finally {
      setBusy(false)
    }
  }

  const required = [{ required: true, whitespace: true, message: t('ledger.required') }]

  return (
    <Form
      form={form}
      layout="vertical"
      requiredMark
      className="layer-form"
      aria-label={t(mode === 'create' ? 'ledger.form.registerTitle' : 'ledger.form.editTitle')}
      initialValues={{
        name: fixedName ?? initial?.name ?? '',
        testDate: initial?.testDate ?? '',
        vin: initial?.vin ?? '',
        vehicleModel: initial?.vehicleModel ?? '',
        executorId: initial?.executorId || undefined,
        batteryConfig: initial?.batteryConfig ?? '',
        comment: initial?.comment ?? '',
        dataset: initial?.dataset ?? '',
        legacyUrl: initial?.legacyUrl ?? '',
      }}
      onFinish={() => void submit()}
    >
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
          <Select allowClear options={members.filter((m) => m.enabled).map((m) => ({ value: m.memberId, label: m.displayName }))} />
        </Form.Item>
      </div>
      <div className="form-pair">
        <Form.Item name="vehicleModel" label={t('ledger.col.model')}>
          <Input autoComplete="off" />
        </Form.Item>
        <Form.Item name="batteryConfig" label={t('ledger.field.battery')}>
          <Input autoComplete="off" />
        </Form.Item>
      </div>
      <Form.Item name="dataset" label={t('ledger.field.dataset')}>
        <Input autoComplete="off" />
      </Form.Item>
      <Form.Item name="legacyUrl" label={t('ledger.field.legacy')}>
        <Input autoComplete="off" spellCheck={false} />
      </Form.Item>
      <Form.Item name="comment" label={t('ledger.field.comment')}>
        <Input.TextArea rows={3} />
      </Form.Item>
      <div className="layer-actions">
        <Button onClick={onClose}>{t('common.cancel')}</Button>
        <Button type="primary" htmlType="submit" loading={busy}>{t('ledger.save')}</Button>
      </div>
    </Form>
  )
}