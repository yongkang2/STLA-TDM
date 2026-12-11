import { useEffect, useRef, type KeyboardEvent } from 'react'
import { useI18n } from '../../i18n/useI18n.ts'
import { addDays, dayKey, kinds, monthGrid, type DaySummary } from './calendarDays.ts'

interface CalendarProps {
  month: Date
  selected: Date
  today: Date
  days: Map<string, DaySummary>
  focusSelected: boolean
  onSelect: (date: Date, byKeyboard: boolean) => void
}

const keyMoves: Record<string, number> = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7 }

export function Calendar({ month, selected, today, days, focusSelected, onSelect }: CalendarProps) {
  const { t, locale } = useI18n()
  const grid = useRef<HTMLDivElement>(null)
  const selectedKey = dayKey(selected)
  const todayKey = dayKey(today)

  useEffect(() => {
    if (focusSelected) grid.current?.querySelector<HTMLButtonElement>(`[data-date="${selectedKey}"]`)?.focus()
  }, [focusSelected, selectedKey])

  const weekdays = Array.from({ length: 7 }, (_, index) =>
    new Intl.DateTimeFormat(locale, { weekday: 'short' }).format(new Date(2024, 0, 1 + index)))

  const onKeyDown = (event: KeyboardEvent) => {
    if (event.ctrlKey || event.metaKey || event.altKey) return
    let target: Date | undefined
    const step = keyMoves[event.key]
    if (step !== undefined) target = addDays(selected, step)
    else if (event.key === 'Home') target = new Date(selected.getFullYear(), selected.getMonth(), 1)
    else if (event.key === 'End') target = new Date(selected.getFullYear(), selected.getMonth() + 1, 0)
    else if (event.key === 'PageUp' || event.key === 'PageDown') {
      const months = event.key === 'PageUp' ? -1 : 1
      const last = new Date(selected.getFullYear(), selected.getMonth() + months + 1, 0).getDate()
      target = new Date(selected.getFullYear(), selected.getMonth() + months, Math.min(selected.getDate(), last))
    }
    if (!target) return
    event.preventDefault()
    onSelect(target, true)
  }

  return (
    <div className="calendar" ref={grid} onKeyDown={onKeyDown}>
      <div className="calendar-weekdays" aria-hidden="true">
        {weekdays.map((name) => <span key={name}>{name}</span>)}
      </div>
      <div className="calendar-grid">
        {monthGrid(month).map((date) => {
          const key = dayKey(date)
          const summary = days.get(key)
          const outside = date.getMonth() !== month.getMonth()
          return (
            <button
              key={key}
              type="button"
              data-date={key}
              className={`calendar-day${outside ? ' outside' : ''}${key === todayKey ? ' today' : ''}`}
              aria-pressed={key === selectedKey}
              aria-current={key === todayKey ? 'date' : undefined}
              aria-label={t('overview.dayLabel', { date: key, count: summary?.count ?? 0 })}
              tabIndex={key === selectedKey ? 0 : -1}
              onClick={() => onSelect(date, false)}
            >
              <span className="calendar-number" aria-hidden="true">{date.getDate()}</span>
              <span className="calendar-dots" aria-hidden="true">
                {kinds.filter((kind) => summary?.kinds.has(kind)).map((kind) => <i key={kind} className={`dot dot-${kind}`} />)}
              </span>
            </button>
          )
        })}
      </div>
    </div>
  )
}
