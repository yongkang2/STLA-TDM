import { Input, Popover } from 'antd'
import { useEffect, useMemo, useRef, useState } from 'react'
import { getLedgerOptions, type ExperimentFilters, type FilterColumn, type Validity } from '../../api/experiments.ts'
import { errorMessageKey } from '../../api/errorMessages.ts'
import { Action, WidgetButton } from '../../app/Action.tsx'
import { useI18n } from '../../i18n/useI18n.ts'
import type { MessageKey } from '../../i18n/messages.ts'
import { validityText } from './validity.ts'

type FilterProps = {
  column: FilterColumn
  label: string
  projectId: string
  categoryId?: string
  testId?: string
  filters: ExperimentFilters
  onApply: (values: string[]) => void
}

export function LedgerFilter({ onNudge, ...props }: FilterProps & { onNudge: (delta: number) => void }) {
  const { t } = useI18n()
  const [open, setOpen] = useState(false)
  const trigger = useRef<HTMLButtonElement>(null)
  const count = props.filters.selections?.[props.column]?.length
  const close = () => {
    setOpen(false)
    trigger.current?.focus({ preventScroll: true })
  }
  return (
    <Popover trigger="click" placement="bottomLeft" open={open} onOpenChange={setOpen} arrow={false} destroyOnHidden
      content={<Choices {...props} close={close} />}>
      <WidgetButton ref={trigger} part="disclosure" className="ledger-heading" aria-haspopup="dialog"
        aria-expanded={open} title={props.label} aria-label={t('ledger.choose', { label: props.label })} data-filtered={count ? true : undefined}
        aria-keyshortcuts="Alt+ArrowLeft Alt+ArrowRight" onKeyDown={event => {
          if (event.key === 'Escape') close()
          if (!event.altKey || !['ArrowLeft', 'ArrowRight'].includes(event.key)) return
          event.preventDefault()
          onNudge(event.key === 'ArrowLeft' ? -16 : 16)
        }}>
        <span>{props.label}</span>
        <svg aria-hidden="true" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.65" strokeLinecap="round" strokeLinejoin="round">
          <path d={count ? 'M2 3h12L9.5 8.5V13l-3 1V8.5z' : 'm4 6 4 4 4-4'} />
        </svg>
      </WidgetButton>
    </Popover>
  )
}

const batch = 80

function Choices({ column, label, projectId, categoryId, testId, filters, onApply, close }: FilterProps & { close: () => void }) {
  const { t, locale } = useI18n()
  const [selected, setSelected] = useState(() => new Set(filters.selections?.[column]))
  const [values, setValues] = useState<string[]>()
  const [error, setError] = useState<MessageKey>()
  const [search, setSearch] = useState('')
  const [limit, setLimit] = useState(batch)
  const panel = useRef<HTMLDivElement>(null)

  useEffect(() => {
    panel.current?.focus({ preventScroll: true })
    const controller = new AbortController()
    void getLedgerOptions(projectId, categoryId, testId, filters, column, controller.signal).then(items => {
      if (controller.signal.aborted) return
      const collator = new Intl.Collator(locale, { numeric: true })
      // Keep previously selected values reachable even when another column excludes them.
      setValues([...new Set([...items, ...(filters.selections?.[column] ?? [])])].sort(collator.compare))
    }).catch(err => { if (!controller.signal.aborted) setError(errorMessageKey(err)) })
    return () => controller.abort()
  }, [projectId, categoryId, testId, column, filters, locale])

  const rows = useMemo(() => {
    const needle = search.trim().toLocaleLowerCase()
    return (values ?? []).map(value => ({
      value, text: column === 'validity' ? t(validityText[value as Validity]) : value || t('ledger.blank'),
    })).filter(row => row.text.toLocaleLowerCase().includes(needle))
  }, [values, column, search, t])

  const all = rows.length > 0 && rows.every(row => selected.has(row.value))
  function toggle(items: string[], checked: boolean) {
    const next = new Set(selected)
    for (const value of items) {
      if (checked) next.add(value)
      else next.delete(value)
    }
    setSelected(next)
  }

  return (
    <div ref={panel} className="ledger-choices" role="dialog" tabIndex={-1} aria-label={label}
      onKeyDown={event => { if (event.key === 'Escape') { event.stopPropagation(); close() } }}>
      <div className="choices-caption"><strong>{label}</strong><span>{t('ledger.chosen', { count: selected.size })}</span></div>
      {error ? <p role="alert">{t(error)}</p> : !values ? <p role="status">{t('common.loading')}</p> : <>
        {values.length > 8 && <Input allowClear aria-label={t('ledger.findValue')} placeholder={t('ledger.findValue')}
          value={search} onChange={event => { setSearch(event.target.value); setLimit(batch) }} />}
        {rows.length > 1 && <label className="choices-all">
          <input type="checkbox" checked={all} ref={node => {
            if (node) node.indeterminate = !all && rows.some(row => selected.has(row.value))
          }} onChange={event => toggle(rows.map(row => row.value), event.target.checked)} />
          {t(search.trim() ? 'ledger.selectMatches' : 'ledger.selectAll')}
        </label>}
        <div className="choices-scroll" key={search}>
          {!rows.length && <p role="status">{t('ledger.noValues')}</p>}
          {rows.slice(0, limit).map(({ value, text }) => (
            <label key={value}><input type="checkbox" checked={selected.has(value)}
              onChange={event => toggle([value], event.target.checked)} /><span>{text}</span></label>
          ))}
          {rows.length > limit && <Action intent="inline" className="link-button" onClick={() => setLimit(limit + batch)}>{t('ledger.moreValues')}</Action>}
        </div>
      </>}
      <div className="ledger-filter-actions">
        <Action intent="utility" size="small" onClick={() => { onApply([]); close() }}>{t('ledger.clearFilter')}</Action>
        <Action intent="primary" size="small" disabled={!values} onClick={() => {
          onApply([...selected])
          close()
        }}>{t('ledger.applyFilters')}</Action>
      </div>
    </div>
  )
}
