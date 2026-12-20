import { Action, WidgetButton } from '../../app/Action.tsx'
import { RollingNumber, RollingText } from '../../app/RollingNumber.tsx'
import { Select } from 'antd'
import { useEffect, useMemo, useRef, useState } from 'react'
import { Link, useNavigate } from 'react-router'
import { activityHref, getActivity, type ActivityItem, type OverviewActivity } from '../../api/overview.ts'
import type { MessageKey } from '../../i18n/messages.ts'
import { useI18n } from '../../i18n/useI18n.ts'
import { keepIfEqual, startPolling } from '../../app/polling.ts'
import { useCatalog } from '../catalog/useCatalog.ts'
import { NameDialog, type NameDialogSpec } from '../catalog/NameDialog.tsx'
import { ProjectIcon } from '../catalog/ProjectIcon.tsx'
import { projectCreateDialog } from '../catalog/projectDialog.ts'
import { Calendar } from './Calendar.tsx'
import { addDays, dayKey, kinds, monthGrid, sameMonth, startOfMonth, type DaySummary } from './calendarDays.ts'

const kindLabel: Record<ActivityItem['kind'], MessageKey> = {
  registered: 'ledger.history.registered',
  uploaded: 'overview.kind.uploaded',
  edited: 'ledger.history.edited',
  validity: 'ledger.history.validity',
}

const emptyActivity: ActivityItem[] = []
const pollIntervalMs = 20_000

export function OverviewPage() {
  const { t, locale } = useI18n()
  const { state, createProject } = useCatalog()
  const navigate = useNavigate()
  const [dialog, setDialog] = useState<NameDialogSpec | null>(null)
  const [today] = useState(() => new Date())
  const [selected, setSelected] = useState(() => new Date(today.getFullYear(), today.getMonth(), today.getDate()))
  const [month, setMonth] = useState(() => startOfMonth(today))
  const [picker, setPicker] = useState<'months' | 'years'>()
  const [year, setYear] = useState(today.getFullYear())
  const monthButton = useRef<HTMLButtonElement>(null)
  const [projectId, setProjectId] = useState<string | undefined>()
  const [focusSelected, setFocusSelected] = useState(false)
  const [response, setResponse] = useState<{ key: string; data?: OverviewActivity }>()
  const [attempt, setAttempt] = useState(0)
  const [expandedActivity, setExpandedActivity] = useState<string>()

  const grid = useMemo(() => monthGrid(month), [month])
  const gridStart = grid[0]!.getTime()
  const gridEnd = addDays(grid[41]!, 1).getTime()
  const catalog = state.status === 'ready' ? state.catalog : undefined
  const activeProjectId = catalog && !catalog.projects.some((project) => project.id === projectId) ? undefined : projectId
  const requestKey = `${gridStart}:${gridEnd}:${activeProjectId ?? ''}:${attempt}`
  const result = response?.key === requestKey ? response : undefined
  const items = useMemo(() => {
    const activity = result?.data?.items ?? emptyActivity
    if (!catalog) return activity
    const ids = new Set(catalog.projects.map((project) => project.id))
    return activity.filter((item) => ids.has(item.projectId))
  }, [catalog, result])
  const stale = result?.data?.stale
  const failed = result && !result.data

  useEffect(() => {
    let current: AbortController
    const load = () => {
      current?.abort()
      const controller = new AbortController()
      current = controller
      void getActivity(new Date(gridStart), new Date(gridEnd), activeProjectId, controller.signal)
        .then((result) => {
          if (!controller.signal.aborted) setResponse((prev) => prev?.key === requestKey && keepIfEqual(prev.data, result) === prev.data ? prev : { key: requestKey, data: result })
        })
        .catch(() => {
          if (!controller.signal.aborted) setResponse({ key: requestKey })
        })
    }
    load()
    const stop = startPolling(load, pollIntervalMs)
    return () => {
      current.abort()
      stop()
    }
  }, [gridStart, gridEnd, activeProjectId, requestKey])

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
  const projects = (state.status === 'ready' ? state.catalog.projects : [])
    .filter((project) => (!activeProjectId || project.id === activeProjectId))
  const allProjects = state.status === 'ready' ? state.catalog.projects : []

  const choose = (date: Date, byKeyboard: boolean) => {
    setPicker(undefined)
    setSelected(date)
    setMonth(startOfMonth(date))
    setFocusSelected(byKeyboard)
  }
  const chooseMonth = (target: Date) => {
    choose(sameMonth(target, today) ? new Date(today.getFullYear(), today.getMonth(), today.getDate()) : target, false)
  }
  const shift = (months: number) => {
    if (picker) {
      setYear(year + months * (picker === 'months' ? 1 : 12))
      return
    }
    chooseMonth(new Date(month.getFullYear(), month.getMonth() + months, 1))
  }

  const time = new Intl.DateTimeFormat(locale, { hour: '2-digit', minute: '2-digit' })
  const monthLabel = new Intl.DateTimeFormat(locale, { month: 'long', year: 'numeric' }).format(month)
  const dayTitle = new Intl.DateTimeFormat(locale, { month: 'long', day: 'numeric', weekday: 'long' }).format(selected)
  const expanded = expandedActivity === selectedKey
  const firstYear = Math.floor(year / 12) * 12
  const title = picker === 'years' ? `${firstYear}–${firstYear + 11}` : picker
    ? new Intl.DateTimeFormat(locale, { year: 'numeric' }).format(new Date(year, 0)) : monthLabel
  const shortMonth = new Intl.DateTimeFormat(locale, { month: 'short' })

  return (
    <div className="overview">
      <div className="overview-head">
        <div>
          <time className="overview-eyebrow" dateTime={dayKey(today)}>{dayKey(today).replaceAll('-', ' / ')}</time>
          <h1>{t('overview.title')}</h1>
        </div>
        <div className="overview-filter">
          <label htmlFor="overview-project" className="sr-only">{t('catalog.vehicle')}</label>
          <Select
            id="overview-project"
            value={activeProjectId ?? ''}
            onChange={(value: string) => setProjectId(value || undefined)}
            options={[{ value: '', label: t('overview.allProjects') }, ...allProjects.map((project) => ({ value: project.id, label: project.name }))]}
          />
        </div>
      </div>
      {(stale) && <p className="field-error" role="status">{t('overview.stale')}</p>}
      {failed && (
        <p className="field-error" role="alert">
          {t('overview.loadFailed')}{' '}
          <Action intent="utility" size="small" onClick={() => setAttempt((count) => count + 1)}>{t('common.retry')}</Action>
        </p>
      )}
      <div className="calendar-card">
        <section className="calendar-pane" role="region" aria-label={t('overview.calendar')} onKeyDown={event => {
          if (picker && event.key === 'Escape') {
            setPicker(undefined)
            monthButton.current?.focus()
          }
        }}>
          <div className="calendar-bar">
            <h2>
              <WidgetButton part="date" ref={monthButton} className="calendar-title" aria-expanded={!!picker}
                onClick={() => {
                  if (!picker) setYear(month.getFullYear())
                  setPicker(picker === 'months' ? 'years' : 'months')
                }}>{title}<svg viewBox="0 0 16 16" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="1.65" aria-hidden="true"><path d="m4 6 4 4 4-4" /></svg></WidgetButton>
            </h2>
            <div className="calendar-nav">
              <Action intent="utility" size="small" onClick={() => choose(new Date(today.getFullYear(), today.getMonth(), today.getDate()), false)}>{t('overview.today')}</Action>
              <Action intent="direction" size="small" className="icon" aria-label={t(picker === 'years' ? 'overview.prevYears' : picker ? 'overview.prevYear' : 'overview.prevMonth')} onClick={() => shift(-1)}>
                <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.65"><path d="m15 6-6 6 6 6" /></svg>
              </Action>
              <Action intent="direction" size="small" className="icon" aria-label={t(picker === 'years' ? 'overview.nextYears' : picker ? 'overview.nextYear' : 'overview.nextMonth')} onClick={() => shift(1)}>
                <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.65"><path d="m9 6 6 6-6 6" /></svg>
              </Action>
            </div>
          </div>
          {picker ? <div className="calendar-picker" onKeyDown={event => {
            const buttons = Array.from(event.currentTarget.querySelectorAll('button'))
            const index = buttons.findIndex(button => button === event.target)
            const next = { ArrowUp: index - 3, ArrowDown: index + 3, ArrowLeft: index - 1,
              ArrowRight: index + 1, Home: 0, End: buttons.length - 1 }[event.key]
            if (next === undefined || index < 0) return
            event.preventDefault()
            buttons[next]?.focus()
          }}>
            {Array.from({ length: 12 }, (_, index) => {
              const date = new Date(year, index, 1)
              return <WidgetButton part="date" key={index}
                aria-pressed={picker === 'years' ? year === firstYear + index : sameMonth(date, month)}
                onClick={() => {
                  if (picker === 'years') {
                    setYear(firstYear + index)
                    setPicker('months')
                  } else chooseMonth(date)
                  monthButton.current?.focus()
                }}>{picker === 'years' ? firstYear + index : shortMonth.format(date)}</WidgetButton>
            })}
          </div> : <Calendar month={month} selected={selected} today={today} days={days} focusSelected={focusSelected} onSelect={choose} />}
          <ul className="calendar-legend">
            {kinds.map((kind) => (
              <li key={kind}><i className={`dot dot-${kind}`} aria-hidden="true" />{t(`overview.legend.${kind}`)}</li>
            ))}
          </ul>
        </section>
        <section className="activity-pane" role="region" aria-label={t('overview.activity')} aria-busy={!result}>
          <div className="activity-heading"><h2>{t('overview.activity')}</h2><span><RollingText format={(n) => t('overview.changeCount', { count: n })} values={[dayItems.length]} /></span></div>
          <p className="activity-date">{dayTitle}</p>
          {!result ? (
            <p className="activity-empty" role="status">{t('common.loading')}</p>
          ) : failed ? null : dayItems.length === 0 ? (
            <p className="activity-empty">{t('overview.emptyDay')}</p>
          ) : (
            <ul className="activity-list" data-expanded={expanded || undefined}>
              {dayItems.map((item) => (
                <li key={item.id}>
                  <Link to={activityHref(item)} className="activity-item">
                    <span className={`activity-tile activity-tile-${item.kind}`} aria-hidden="true">
                      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.65">
                        <path d={item.kind === 'uploaded' ? 'M12 16V3 m-5 5 5-5 5 5 M4 15v5h16v-5' : item.kind === 'edited' ? 'm5 15-1 5 5-1 11-11-4-4z M13 7l4 4' : 'm4 12 5 5L20 6'} />
                      </svg>
                    </span>
                    <span className="activity-text">
                      <span className="activity-detail">{item.uploadName ?? item.recordName ?? item.vin}</span>
                      <span className="activity-kind">{t(kindLabel[item.kind])}</span>
                      <span className="activity-meta">{item.projectName} · {item.actorName}</span>
                    </span>
                    <time dateTime={item.at}>{time.format(new Date(item.at))}</time>
                  </Link>
                </li>
              ))}
            </ul>
          )}
          {dayItems.length > 3 && <WidgetButton part="disclosure" className="overview-more" aria-expanded={expanded}
            onClick={() => setExpandedActivity(expanded ? undefined : selectedKey)}>
            {expanded ? t('overview.showLess') : t('overview.showAll', { count: dayItems.length })}
          </WidgetButton>}
        </section>
      </div>
      <section className="project-cards" role="region" aria-label={t('overview.projects')}>
        <div className="files-actions">
          <h2>{t('overview.projects')} <small><RollingNumber value={projects.length} /></small></h2>
          <Action intent="primary" onClick={() => setDialog(projectCreateDialog(createProject, (project) => { void navigate(`/experiments/${project.id}`) }))}>
            {t('catalog.newVehicle')}
          </Action>
        </div>
        <ul>
          {projects.map((project) => (
            <li key={project.id}>
              <Link to={`/experiments/${encodeURIComponent(project.id)}`} className="project-card">
                <span className="project-card-top" aria-hidden="true">
                  <span className="project-card-icon"><ProjectIcon icon={project.icon} /></span>
                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.65"><path d="M5 12h14 m-6-6 6 6-6 6" /></svg>
                </span>
                <span className="project-card-text">
                  <span className="project-card-name">{project.name}</span>
                  <span className="project-card-count project-card-description">{project.description || t('project.noDescription')}</span>
                  <span className="project-card-count"><RollingText format={(a, b) => t('overview.summary', { records: a, files: b })} values={[project.recordCount ?? 0, project.fileCount ?? 0]} /></span>
                  <span className="project-card-count">{project.updatedAt ? t('overview.updated', { date: new Intl.DateTimeFormat(locale, { dateStyle: 'medium' }).format(new Date(project.updatedAt)) }) : t('overview.noUpdate')}</span>
                </span>
              </Link>
            </li>
          ))}
        </ul>
      </section>
      <NameDialog spec={dialog} onClose={() => setDialog(null)} />
    </div>
  )
}
