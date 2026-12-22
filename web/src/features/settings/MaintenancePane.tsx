import { memo, useEffect, useMemo, useRef, useState } from 'react'
import { Select } from 'antd'
import { ViewChoice } from '../../app/Choices.tsx'
import { Action } from '../../app/Action.tsx'
import { apiFetch } from '../../api/client.ts'
import { errorMessageKey } from '../../api/errorMessages.ts'
import { useI18n } from '../../i18n/useI18n.ts'
import type { MessageKey } from '../../i18n/messages.ts'
import { MenuIcon } from '../../app/ContextMenu.tsx'
import { useCatalog } from '../catalog/useCatalog.ts'
import { useTeam } from '../team/useTeam.ts'

interface CheckResult {
  checkedItems: number
  issues: { itemId: string; path: string; code: string }[]
}

export const MaintenancePane = memo(function MaintenancePane() {
  const { t, locale } = useI18n()
  const { state: team } = useTeam()
  const { state: catalog } = useCatalog()
  const member = team.status === 'ready' ? team.team : undefined
  const [backup, setBackup] = useState<{ path: string | null; createdAt: string | null }>()
  const [completed, setCompleted] = useState(false)
  const [backupError, setBackupError] = useState(false)
  const [copied, setCopied] = useState(false)
  const [backingUp, setBackingUp] = useState(false)
  useEffect(() => {
    const controller = new AbortController()
    void apiFetch<NonNullable<typeof backup>>('/api/maintenance/backup', { signal: controller.signal })
      .then(status => { if (!controller.signal.aborted) setBackup(status) })
      .catch(() => { if (!controller.signal.aborted) setBackupError(true) })
    return () => controller.abort()
  }, [])
  const [project, setProject] = useState<string>()
  const [mode, setMode] = useState<'quick' | 'full'>('quick')
  const [busy, setBusy] = useState(false)
  const [result, setResult] = useState<{ report: CheckResult; date: Date; projectName: string }>()
  const [error, setError] = useState<MessageKey>()
  const [openedAt] = useState(() => Date.now())
  const request = useRef<AbortController | null>(null)
  useEffect(() => () => request.current?.abort(), [])
  const projects = catalog.status === 'ready' ? catalog.catalog.projects : []
  const target = projects.find(item => item.id === project)
  const dateFormat = useMemo(() => new Intl.DateTimeFormat(locale, { dateStyle: 'medium', timeStyle: 'short' }), [locale])
  const next = backup?.createdAt ? Date.parse(backup.createdAt) + 7 * 86_400_000 : 0
  const locked = busy || backingUp || member?.offline
  async function createBackup() {
    if (locked) return
    const controller = new AbortController()
    request.current = controller
    setCompleted(false)
    setBackingUp(true)
    setBackupError(false)
    setCopied(false)
    try {
      const status = await apiFetch<NonNullable<typeof backup>>('/api/maintenance/backup', { method: 'POST', signal: controller.signal })
      if (!controller.signal.aborted) { setBackup(status); setCompleted(true) }
    } catch {
      if (!controller.signal.aborted) setBackupError(true)
    } finally {
      if (!controller.signal.aborted) setBackingUp(false)
    }
  }

  async function check() {
    if (!target || busy || member?.offline) return
    const controller = new AbortController()
    request.current = controller
    setBusy(true)
    setError(undefined)
    setResult(undefined)
    try {
      const report = await apiFetch<CheckResult>(`/api/projects/${encodeURIComponent(target.id)}/maintenance/consistency?quick=${mode === 'quick'}`,
        { signal: controller.signal })
      if (!controller.signal.aborted) setResult({ report, date: new Date(), projectName: target.name })
    } catch (err) {
      if (!controller.signal.aborted) setError(errorMessageKey(err))
    } finally {
      if (!controller.signal.aborted) setBusy(false)
    }
  }

  return (
    <div className="ledger-filter-form">
      <section className="maintenance-card">
        <h4>{t('maintenance.backup')}</h4>
        <p className="setting-help">{t('maintenance.backupHelp')}</p>
        <div className="backup-summary" role="status">
          {backup?.createdAt && <>
            <p>{t('maintenance.lastBackup', { date: dateFormat.format(new Date(backup.createdAt)) })}</p>
            <p className="backup-path" tabIndex={0} data-full={backup.path}>{backup.path}</p>
          </>}
          {backup && <p className="setting-help">{next <= openedAt ? t('maintenance.backupDue') :
            t('maintenance.backupNext', { date: dateFormat.format(new Date(next)) })}</p>}
          {!backup && !backupError && <p className="setting-help">{t('common.loading')}</p>}
          {backupError && <p role="alert" className="team-error">{t('maintenance.backupFailed')}</p>}
        </div>
        <div className="pane-actions">
          {completed && <span role="status" className="backup-success">{t('maintenance.backupDone')}</span>}
          {backup?.path && <Action intent="utility" onClick={() => {
            void navigator.clipboard.writeText(backup.path!).then(() => setCopied(true)).catch(() => setCopied(false))
          }}>{t(copied ? 'maintenance.copied' : 'maintenance.copy')}</Action>}
          {backingUp && <Action intent="secondary" onClick={() => { request.current?.abort(); setBackingUp(false) }}>{t('common.cancel')}</Action>}
          <Action intent="primary" loading={backingUp} disabled={locked || (!backup && !backupError)} onClick={() => void createBackup()}>
            <MenuIcon action="download" />{t(backingUp ? 'maintenance.creating' : 'maintenance.createBackup')}
          </Action>
        </div>
      </section>
      <section className="maintenance-card">
        <div className="check-heading">
          <h4>{t('maintenance.check')}</h4>
          <fieldset disabled={Boolean(locked)} className="check-mode">
            <ViewChoice scope="maintenance" label={t('maintenance.mode')} value={mode}
              items={[{ value: 'quick', label: t('maintenance.quickLabel') }, { value: 'full', label: t('maintenance.fullLabel') }]}
              onChange={next => { if (!locked) { setMode(next === 'full' ? 'full' : 'quick'); setResult(undefined) } }} />
          </fieldset>
        </div>
        <p className="setting-help">{t(mode === 'quick' ? 'maintenance.quick' : 'maintenance.full')}</p>
        <div className="check-controls">
          <Select id="maintenance-project" aria-label={t('maintenance.project')} value={project} disabled={locked}
            onChange={id => { setProject(id); setResult(undefined) }} placeholder={t('maintenance.chooseProject')}
            options={projects.map(item => ({ value: item.id, label: item.name }))} />
          {busy && <Action intent="secondary" onClick={() => { request.current?.abort(); setBusy(false) }}>{t('common.cancel')}</Action>}
          <Action intent="secondary" loading={busy} disabled={!target || locked} onClick={() => void check()}>{t('maintenance.start')}</Action>
        </div>
        {error && <p role="alert" className="team-error">{t(error)}</p>}
        {result && (
          <div role="status">
            <p>{result.projectName} · {dateFormat.format(result.date)}</p>
            <p>{t('maintenance.result', { checked: result.report.checkedItems, issues: result.report.issues.length })}</p>
            {result.report.issues.length > 0 && <ul className="maintenance-issues" tabIndex={0}>
              {result.report.issues.map(issue => <li key={JSON.stringify(issue)}>{issue.itemId} {issue.path} · {issue.code}</li>)}
            </ul>}
          </div>
        )}
      </section>
    </div>
  )
})
