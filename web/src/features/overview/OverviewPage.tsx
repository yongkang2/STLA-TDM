import { Button, Select } from 'antd'
import { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router'
import { activityHref, getActivity, type ActivityItem } from '../../api/overview.ts'
import type { MessageKey } from '../../i18n/messages.ts'
import { useI18n } from '../../i18n/useI18n.ts'
import { useCatalog } from '../catalog/useCatalog.ts'
import { Calendar } from './Calendar.tsx'
import { addDays, dayKey, kinds, monthGrid, sameMonth, startOfMonth, type DaySummary } from './calendarDays.ts'

const kindLabel: Record<ActivityItem['kind'], MessageKey> = {
  registered: 'ledger.history.registered',
  uploaded: 'overview.kind.uploaded',
  edited: 'ledger.history.edited',
  validity: 'ledger.history.validity',
}

export function OverviewPage() {
  const { t, locale } = useI18n()
  const { state } = useCatalog()
  const [today] = useState(() => new Date())
  const [selected, setSelected] = useState(() => new Date(today.getFullYear(), today.getMonth(), today.getDate()))
  const [month, setMonth] = useState(() => startOfMonth(today))
  const [projectId, setProjectId] = useState<string | undefined>()
  const [focusSelected, setFocusSelected] = useState(false)
  const [items, setItems] = useState<ActivityItem[]>([])
  const [stale, setStale] = useState(false)
  const [failed, setFailed] = useState(false)
  const [attempt, setAttempt] = useState(0)

  const grid = useMemo(() => monthGrid(month), [month])
  const gridStart = grid[0]!.getTime()
  const gridEnd = addDays(grid[41]!, 1).getTime()

  useEffect(() => {
    const controller = new AbortController()
    getActivity(new Date(gridStart), new Date(gridEnd), projectId, controller.signal)
      .then((result) => {
        setItems(result.items)
        setStale(result.stale)
        setFailed(false)
      })
      .catch(() => {
        if (!controller.signal.aborted) setFailed(true)
      })
    return () => controller.abort()
  }, [gridStart, gridEnd, projectId, attempt])

  const days = useMemo(() => {
    const map = new Map<string, DaySummary>()
    for (const item of items) {
      const key = dayKey(new Date(item.at))
      const day = map.get(key) ?? { count: 0, kinds: new Set() }
      day.count += 1
      day.kinds.add(item.kind)
      map.set(key, day)
    }
    return map
  }, [items])

  const selectedKey = dayKey(selected)
  const dayItems = items
    .filter((item) => dayKey(new Date(item.at)) === selectedKey)
    .sort((a, b) => Date.parse(b.at) - Date.parse(a.at))
  const monthCounts = new Map<string, number>()
  for (const item of items)
    if (sameMonth(new Date(item.at), month)) monthCounts.set(item.projectId, (monthCounts.get(item.projectId) ?? 0) + 1)

  const projects = (state.status === 'ready' ? state.catalog.projects : [])
    .filter((project) => !project.archived && (!projectId || project.id === projectId))
  const allProjects = state.status === 'ready' ? state.catalog.projects.filter((project) => !project.archived) : []

  const choose = (date: Date, byKeyboard: boolean) => {
    setSelected(date)
    setMonth(startOfMonth(date))
    setFocusSelected(byKeyboard)
  }
  const shift = (months: number) => {
    const target = new Date(month.getFullYear(), month.getMonth() + months, 1)
    choose(sameMonth(target, today) ? new Date(today.getFullYear(), today.getMonth(), today.getDate()) : target, false)
  }

  const time = new Intl.DateTimeFormat(locale, { hour: '2-digit', minute: '2-digit' })
  const monthTitle = new Intl.DateTimeFormat(locale, { year: 'numeric', month: 'long' }).format(month)
  const dayTitle = new Intl.DateTimeFormat(locale, { dateStyle: 'full' }).format(selected)

  return (
    <div className="overview">
      <div className="overview-head">
        <h1>{t('overview.title')}</h1>
        <div className="overview-filter">
          <label htmlFor="overview-project" className="sr-only">{t('catalog.vehicle')}</label>
          <Select
            id="overview-project"
            value={projectId ?? ''}
            style={{ minWidth: 200 }}
            onChange={(value: string) => setProjectId(value || undefined)}
            options={[{ value: '', label: t('overview.allProjects') }, ...allProjects.map((project) => ({ value: project.id, label: project.name }))]}
          />
        </div>
      </div>
      {(stale) && <p className="field-error" role="status">{t('overview.stale')}</p>}
      {failed && (
        <p className="field-error" role="alert">
          {t('overview.loadFailed')}{' '}
          <Button size="small" onClick={() => setAttempt((count) => count + 1)}>{t('common.retry')}</Button>
        </p>
      )}
      <div className="calendar-card">
        <section className="calendar-pane" role="region" aria-label={t('overview.calendar')}>
          <div className="calendar-bar">
            <h2>{monthTitle}</h2>
            <div className="calendar-nav">
              <button type="button" className="ghost" onClick={() => choose(new Date(today.getFullYear(), today.getMonth(), today.getDate()), false)}>{t('overview.today')}</button>
              <button type="button" className="ghost icon" aria-label={t('overview.prevMonth')} onClick={() => shift(-1)}>
                <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8"><path d="m15 6-6 6 6 6" /></svg>
              </button>
              <button type="button" className="ghost icon" aria-label={t('overview.nextMonth')} onClick={() => shift(1)}>
                <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8"><path d="m9 6 6 6-6 6" /></svg>
              </button>
            </div>
          </div>
          <Calendar month={month} selected={selected} today={today} days={days} focusSelected={focusSelected} onSelect={choose} />
          <ul className="calendar-legend">
            {kinds.map((kind) => (
              <li key={kind}><i className={`dot dot-${kind}`} aria-hidden="true" />{t(`overview.legend.${kind}`)}</li>
            ))}
          </ul>
        </section>
        <section className="activity-pane" role="region" aria-label={t('overview.activity')}>
          <h2>{dayTitle}</h2>
          {dayItems.length === 0 ? (
            <p className="activity-empty">{t('overview.emptyDay')}</p>
          ) : (
            <ul className="activity-list">
              {dayItems.map((item) => (
                <li key={item.id}>
                  <Link to={activityHref(item)} className="activity-item">
                    <i className={`dot dot-${item.kind}`} aria-hidden="true" />
                    <span className="activity-text">
                      <span className="activity-kind">{t(kindLabel[item.kind])}</span>
                      <span className="activity-detail">{item.uploadName ?? item.recordName ?? item.vin}</span>
                      <span className="activity-meta">{item.projectName} · {item.actorName}</span>
                    </span>
                    <time dateTime={item.at}>{time.format(new Date(item.at))}</time>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
      <section className="project-cards" role="region" aria-label={t('overview.projects')}>
        <h2>{t('overview.projects')}</h2>
        <ul>
          {projects.map((project) => (
            <li key={project.id}>
              <Link to={`/experiments/${encodeURIComponent(project.id)}`} className="project-card">
                <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8"><path d="M3.5 7.5a1.5 1.5 0 0 1 1.5-1.5h4l2 2h8a1.5 1.5 0 0 1 1.5 1.5v8a1.5 1.5 0 0 1-1.5 1.5H5a1.5 1.5 0 0 1-1.5-1.5z" /></svg>
                <span className="project-card-text">
                  <span className="project-card-name">{project.name}</span>
                  <span className="project-card-count">{t('overview.cardCount', { count: monthCounts.get(project.id) ?? 0 })}</span>
                </span>
              </Link>
            </li>
          ))}
        </ul>
      </section>
    </div>
  )
}
