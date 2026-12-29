import { useState } from 'react'
import { Action } from '../../app/Action.tsx'
import { LayerModal } from '../../app/Layers.tsx'
import type { ColumnLayout } from '../../app/preferences.ts'
import { useI18n } from '../../i18n/useI18n.ts'

export function LedgerColumns({ open, options, hidden, onApply, onClose, afterClose }: {
  open: boolean
  options: { id: string; label: string }[]
  hidden: string[]
  onApply: (layout: ColumnLayout, reset: boolean) => void
  onClose: () => void
  afterClose: () => void
}) {
  const { t } = useI18n()
  const [order, setOrder] = useState(options)
  const [invisible, setInvisible] = useState(hidden)

  return (
    <LayerModal open={open} title={t('ledger.columns')} onCancel={onClose} afterClose={afterClose} footer={null}>
      <ColumnChoices order={order} hidden={invisible} onOrder={setOrder} onHidden={setInvisible} />
      <div className="ledger-filter-actions">
        <Action intent="utility" onClick={() => onApply({ order: [], hidden: [] }, true)}>{t('ledger.defaultColumns')}</Action>
        <Action intent="secondary" onClick={onClose}>{t('common.cancel')}</Action>
        <Action intent="primary" onClick={() => onApply({ order: order.map(option => option.id), hidden: invisible }, false)}>{t('ledger.applyColumns')}</Action>
      </div>
    </LayerModal>
  )
}

type ColumnOption = { id: string; label: string }

export function ColumnChoices({ order, hidden, onOrder, onHidden }: {
  order: ColumnOption[]
  hidden: string[]
  onOrder: (value: ColumnOption[]) => void
  onHidden: (value: string[]) => void
}) {
  const { t } = useI18n()
  function move(index: number, direction: number) {
    const next = [...order]
    const target = index + direction
    if (target < 0 || target >= next.length) return
    const [item] = next.splice(index, 1)
    next.splice(target, 0, item!)
    onOrder(next)
  }

  return (
    <ul className="column-choices">
        {order.map(({ id, label }, index) => (
          <li key={id}>
            <label><input type="checkbox" checked={!hidden.includes(id)} onChange={event => {
              onHidden(event.target.checked ? hidden.filter(value => value !== id) : [...hidden, id])
            }} /> {label}</label>
            <span>
              <Action intent="icon" size="small" disabled={index === 0} aria-label={t('ledger.columnUp', { label })}
                onClick={() => move(index, -1)}>↑</Action>
              <Action intent="icon" size="small" disabled={index === order.length - 1} aria-label={t('ledger.columnDown', { label })}
                onClick={() => move(index, 1)}>↓</Action>
            </span>
          </li>
        ))}
    </ul>
  )
}
