import { useEffect, useRef, useState } from 'react'
import { Input, Select } from 'antd'
import { Action } from '../../app/Action.tsx'
import { LayerModal } from '../../app/Layers.tsx'
import { useExportTemplates } from '../../app/preferences.ts'
import { ledgerExport, noFilters, type ExperimentFilters } from '../../api/experiments.ts'
import { errorMessageKey } from '../../api/errorMessages.ts'
import { useI18n } from '../../i18n/useI18n.ts'
import type { Locale, MessageKey } from '../../i18n/messages.ts'
import { ColumnChoices } from './LedgerColumns.tsx'

const labels = {
  vehicle: 'ledger.col.vehicle', name: 'ledger.col.name', date: 'ledger.col.date', executor: 'ledger.col.executor',
  battery: 'ledger.field.battery', validity: 'ledger.col.validity', comment: 'ledger.field.comment', files: 'ledger.col.files',
} satisfies Record<string, MessageKey>
const columnIds = Object.keys(labels) as (keyof typeof labels)[]

export function LedgerExport({ open, projectId, categoryId, testId, memberId, current, ascending, onClose, afterClose }: {
  open: boolean
  projectId: string
  categoryId?: string
  testId?: string
  memberId?: string | null
  ascending: boolean
  current: ExperimentFilters
  onClose: () => void
  afterClose: () => void
}) {
  const { t, locale } = useI18n()
  const { templates, save } = useExportTemplates(memberId)
  const [order, setOrder] = useState<string[]>(columnIds)
  const [hidden, setHidden] = useState<string[]>([])
  const [language, setLanguage] = useState<Locale>(locale)
  const [scope, setScope] = useState<'all' | 'filtered' | 'template'>('filtered')
  const [templateName, setTemplateName] = useState('')
  const [selected, setSelected] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<MessageKey>()
  const request = useRef<AbortController | null>(null)
  useEffect(() => () => request.current?.abort(), [])
  const template = templates.find(item => item.name === selected)
  const filters = scope === 'all' ? noFilters : scope === 'template' && template ? template.filters : current
  const selectedColumns = order.filter(id => !hidden.includes(id))

  function cancel() {
    request.current?.abort()
    setBusy(false)
    onClose()
  }

  function applyTemplate(name: string) {
    setSelected(name)
    const chosen = templates.find(item => item.name === name)
    setScope(chosen ? 'template' : 'filtered')
    setTemplateName(name)
    if (!chosen) return
    setOrder(chosen.order)
    setHidden(chosen.hidden)
    setLanguage(chosen.locale)
  }

  function saveTemplate() {
    const name = templateName.trim()
    if (!name || !selectedColumns.length) return
    save([...templates.filter(item => item.name !== name), { name, order, hidden, locale: language, filters }])
    setSelected(name)
  }

  async function download() {
    if (busy || !selectedColumns.length) return
    const controller = new AbortController()
    request.current = controller
    setBusy(true)
    setError(undefined)
    try {
      const response = await ledgerExport(projectId, categoryId, filters, language, testId, selectedColumns, ascending, controller.signal)
      const file = await response.blob()
      if (controller.signal.aborted) return
      const url = URL.createObjectURL(file)
      const link = document.createElement('a')
      link.href = url
      link.download = 'STLA-TDM-ledger.xlsx'
      document.body.append(link)
      link.click()
      link.remove()
      window.setTimeout(() => URL.revokeObjectURL(url), 30_000)
      onClose()
    } catch (err) {
      if (!controller.signal.aborted) setError(errorMessageKey(err))
    } finally {
      if (!controller.signal.aborted) setBusy(false)
    }
  }

  return (
    <LayerModal open={open} centered width={560} title={t('ledger.export')} onCancel={cancel} afterClose={afterClose} footer={null}>
      <div className="ledger-filter-form export-form">
        <div className="export-fields">
          <div>
            <label htmlFor="ledger-export-scope">{t('ledger.exportScope')}</label>
            <Select id="ledger-export-scope" value={scope} onChange={setScope} options={[
              { value: 'all', label: t('ledger.exportAll') }, { value: 'filtered', label: t('ledger.exportFiltered') },
              ...(template ? [{ value: 'template' as const, label: t('ledger.exportTemplateFilters') }] : []),
            ]} />
          </div>
          <div>
            <label htmlFor="ledger-export-language">{t('ledger.exportLanguage')}</label>
            <Select id="ledger-export-language" value={language} onChange={setLanguage}
              options={[{ value: 'zh-CN', label: '简体中文' }, { value: 'en-US', label: 'English' }]} />
          </div>
        </div>
        <ColumnChoices order={order.map(id => ({ id, label: t(labels[id as keyof typeof labels]) }))} hidden={hidden}
          onOrder={items => setOrder(items.map(item => item.id))} onHidden={setHidden} />
        <div className="export-fields">
          <div>
            <label htmlFor="ledger-export-template">{t('ledger.exportTemplates')}</label>
            <Select id="ledger-export-template" value={selected} onChange={applyTemplate} options={[
              { value: '', label: t('ledger.exportCustom') }, ...templates.map(item => ({ value: item.name, label: item.name })),
            ]} />
          </div>
          <label>{t('ledger.exportTemplateName')}
            <Input value={templateName} maxLength={64} onChange={event => setTemplateName(event.target.value)} />
          </label>
        </div>
        <div className="ledger-filter-actions template-actions">
          {template && <Action intent="utility" onClick={() => {
            save(templates.filter(item => item.name !== selected))
            applyTemplate('')
          }}>{t('ledger.exportDeleteTemplate')}</Action>}
          <Action intent="utility" disabled={!templateName.trim() || !selectedColumns.length} onClick={saveTemplate}>{t('ledger.exportSaveTemplate')}</Action>
        </div>
        {error && <p role="alert" className="team-error">{t(error)}</p>}
        <div className="ledger-filter-actions">
          <Action intent="secondary" onClick={cancel}>{t('common.cancel')}</Action>
          <Action intent="primary" loading={busy} disabled={!selectedColumns.length} onClick={() => void download()}>{t('ledger.export')}</Action>
        </div>
      </div>
    </LayerModal>
  )
}
