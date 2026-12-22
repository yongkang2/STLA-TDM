import { useEffect, useId, useState } from 'react'
import { WidgetButton } from '../../app/Action.tsx'
import { apiFetch } from '../../api/client.ts'
import { errorMessageKey } from '../../api/errorMessages.ts'
import { useI18n } from '../../i18n/useI18n.ts'
import type { MessageKey } from '../../i18n/messages.ts'

const actions = {
  login: 'activity.login', logout: 'activity.logout', backup: 'maintenance.backup', password: 'account.changePassword',
  preview: 'activity.preview', download: 'uploads.download', export: 'ledger.export', consistency: 'maintenance.start',
} satisfies Record<string, MessageKey>

type ActivityEntry = { occurredAt: string; action: keyof typeof actions; status: number }

export function LocalActivity() {
  const { t } = useI18n()
  const id = useId()
  const [open, setOpen] = useState(false)
  const [visited, setVisited] = useState(false)
  return (
    <div className="local-activity">
      <WidgetButton part="disclosure" aria-expanded={open} aria-controls={id}
        onClick={() => { setVisited(true); setOpen(value => !value) }}>
        <svg aria-hidden="true" width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.65" strokeLinecap="round"><path d="M4 6h1m4 0h11M4 12h1m4 0h11M4 18h1m4 0h11" /></svg>
        {t('activity.title')}
        <svg aria-hidden="true" width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.65" strokeLinecap="round" strokeLinejoin="round"><path d="m9 6 6 6-6 6" /></svg>
      </WidgetButton>
      <div className="activity-reveal" id={id} inert={!open} aria-hidden={!open}>
        <div className="activity-clip">
          {visited && <ActivityContents />}
        </div>
      </div>
    </div>
  )
}

function ActivityContents() {
  const { t, locale } = useI18n()
  const [rows, setRows] = useState<ActivityEntry[]>()
  const [error, setError] = useState<MessageKey>()
  useEffect(() => {
    const controller = new AbortController()
    void apiFetch<ActivityEntry[]>('/api/account/activity', { signal: controller.signal })
      .then(response => { if (!controller.signal.aborted) setRows(response) })
      .catch(err => { if (!controller.signal.aborted) setError(errorMessageKey(err)) })
    return () => controller.abort()
  }, [])
  if (error) return <p role="alert">{t(error)}</p>
  if (!rows) return <p role="status">{t('activity.loading')}</p>
  if (!rows.length) return <p>{t('activity.empty')}</p>
  const format = new Intl.DateTimeFormat(locale, { dateStyle: 'medium', timeStyle: 'medium' })
  return (
    <ul className="tip-list maintenance-issues" tabIndex={0}>
      {rows.map((row, index) => (
        <li key={`${row.occurredAt}-${index}`}>
          <time dateTime={row.occurredAt}>{format.format(new Date(row.occurredAt))}</time>
          <span>{t(actions[row.action])}</span>
          <span>{t(row.status < 400 ? 'activity.accepted' : 'activity.failed', { status: row.status })}</span>
        </li>
      ))}
    </ul>
  )
}
