import { Alert, Form, Input, Modal, Select } from 'antd'
import { useEffect, useState } from 'react'
import { ApiError } from '../../api/client.ts'
import { errorMessageKey } from '../../api/errorMessages.ts'
import type { Experiment, ExperimentFields } from '../../api/experiments.ts'
import type { MemberView } from '../../api/team.ts'
import { useI18n } from '../../i18n/useI18n.ts'

interface Props {
  open: boolean
  mode: 'create' | 'edit'
  initial?: Experiment
  members: MemberView[]
  defaultExecutorId: string | null
  onClose: () => void
  onSubmit: (fields: ExperimentFields) => Promise<void>
}

const fieldNames = ['name', 'testDate', 'vin', 'vehicleModel', 'executorId', 'batteryConfig', 'comment', 'dataset', 'legacyUrl'] as const

function today(): string {
  const now = new Date()
  const month = String(now.getMonth() + 1).padStart(2, '0')
  const day = String(now.getDate()).padStart(2, '0')
  return `${now.getFullYear()}-${month}-${day}`
}

// Registration and edit form. The date defaults to today and the executing engineer to the current member.
export function ExperimentForm({ open, mode, initial, members, defaultExecutorId, onClose, onSubmit }: Props) {
  const { t } = useI18n()
  const [form] = Form.useForm<ExperimentFields>()
  const [busy, setBusy] = useState(false)
  const [formError, setFormError] = useState<string>()

  useEffect(() => {
    if (!open) return
    form.setFieldsValue({
      name: initial?.name ?? '',
      testDate: initial?.testDate ?? today(),
      vin: initial?.vin ?? '',
      vehicleModel: initial?.vehicleModel ?? '',
      executorId: initial?.executorId ?? defaultExecutorId ?? undefined,
      batteryConfig: initial?.batteryConfig ?? '',
      comment: initial?.comment ?? '',
      dataset: initial?.dataset ?? '',
      legacyUrl: initial?.legacyUrl ?? '',
    })
  }, [open, initial, defaultExecutorId, form])

  const submit = async () => {
    const values = await form.validateFields().catch(() => undefined)
    if (!values || busy) return
    setBusy(true)
    setFormError(undefined)
    try {
      await onSubmit(values)
      onClose()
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
    <Modal
      open={open}
      title={t(mode === 'create' ? 'ledger.form.registerTitle' : 'ledger.form.editTitle')}
      okText={t('ledger.save')}
      cancelText={t('common.cancel')}
      confirmLoading={busy}
      onOk={() => void submit()}
      onCancel={onClose}
      destroyOnHidden
      width={560}
    >
      {formError && <Alert type="error" showIcon title={formError} role="alert" style={{ marginBottom: 12 }} />}
      <Form form={form} layout="vertical" requiredMark onFinish={() => void submit()}>
        <Form.Item name="name" label={t('ledger.col.name')} rules={required}>
          <Input autoComplete="off" />
        </Form.Item>
        <Form.Item name="testDate" label={t('ledger.col.date')} rules={required}>
          <Input type="date" />
        </Form.Item>
        <Form.Item name="vin" label={t('ledger.col.vin')} rules={required}>
          <Input autoComplete="off" spellCheck={false} />
        </Form.Item>
        <Form.Item name="vehicleModel" label={t('ledger.col.model')} rules={required}>
          <Input autoComplete="off" />
        </Form.Item>
        <Form.Item name="executorId" label={t('ledger.col.executor')} rules={[{ required: true, message: t('ledger.required') }]}>
          <Select options={members.filter((m) => m.enabled).map((m) => ({ value: m.memberId, label: m.displayName }))} />
        </Form.Item>
        <Form.Item name="batteryConfig" label={t('ledger.field.battery')}>
          <Input autoComplete="off" />
        </Form.Item>
        <Form.Item name="dataset" label={t('ledger.field.dataset')}>
          <Input autoComplete="off" />
        </Form.Item>
        <Form.Item name="legacyUrl" label={t('ledger.field.legacy')}>
          <Input autoComplete="off" spellCheck={false} />
        </Form.Item>
        <Form.Item name="comment" label={t('ledger.field.comment')}>
          <Input.TextArea rows={3} />
        </Form.Item>
      </Form>
    </Modal>
  )
}
