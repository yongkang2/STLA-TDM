import { useRef, useState } from 'react'
import { Link, Navigate, useLocation } from 'react-router'
import { ApiError } from '../../api/client.ts'
import { errorMessageKey } from '../../api/errorMessages.ts'
import type { TeamStateName } from '../../api/team.ts'
import { FormSummary } from '../../app/FormSummary.tsx'
import { CopyValueButton } from '../../app/CopyValueButton.tsx'
import { LayerModal } from '../../app/Layers.tsx'
import type { MessageKey } from '../../i18n/messages.ts'
import { useI18n } from '../../i18n/useI18n.ts'
import { StatusScreen } from '../account/StatusScreen.tsx'
import { EntryPanel } from '../workspace/EntryPanel.tsx'
import { useWorkspace } from '../workspace/useWorkspace.ts'
import { useAuth } from '../account/useAuth.ts'
import { useTeam } from './useTeam.ts'

const copy: Record<Exclude<TeamStateName, 'approved' | 'noWorkspace'>, { title: MessageKey; body: MessageKey }> = {
  noTeam: { title: 'team.noTeam.title', body: 'team.noTeam.body' },
  unrequested: { title: 'team.request.title', body: 'team.request.body' },
  pending: { title: 'team.pending.title', body: 'team.pending.body' },
  rejected: { title: 'team.rejected.title', body: 'team.rejected.body' },
  revoked: { title: 'team.revoked.title', body: 'team.revoked.body' },
  disabled: { title: 'team.disabled.title', body: 'team.disabled.body' },
  removed: { title: 'team.removed.title', body: 'team.removed.body' },
  unreachable: { title: 'team.unreachable.title', body: 'team.unreachable.body' },
}

// Where a computer waits until an administrator has approved it.
export function JoinPage() {
  const { t, locale } = useI18n()
  const { signOut } = useAuth()
  const { state, refresh, create, join, retry } = useTeam()
  const { state: workspace, checkNow } = useWorkspace()
  const { state: destination } = useLocation()
  const [busy, setBusy] = useState(false)
  const [failure, setFailure] = useState<MessageKey>()
  const [creating, setCreating] = useState(false)
  const [applicationName, setApplicationName] = useState<string>()
  const [nameError, setNameError] = useState(false)
  const [summary, setSummary] = useState(false)
  const nameInput = useRef<HTMLInputElement>(null)

  if (state.status !== 'ready') return <StatusScreen state={state} retry={retry} stage="preparing" />
  const { team } = state
  if (team.state === 'approved') return <Navigate to={(destination as { from?: string } | null)?.from ?? '/overview'} replace />
  if (team.state === 'noWorkspace') return <Navigate to="/setup" replace state={destination} />
  const confirming = creating && team.state === 'noTeam'
  const canApply = team.state === 'unrequested' || team.state === 'rejected' || team.state === 'revoked'
  const name = applicationName ?? team.application?.displayName ?? ''

  const run = async (action: () => Promise<void>) => {
    if (busy) return
    setBusy(true)
    setFailure(undefined)
    try {
      await action()
    } catch (error) {
      setFailure(errorMessageKey(error))
      if (action === create && error instanceof ApiError && error.code === 'team-exists') {
        setCreating(false)
        try {
          await refresh()
        } catch (refreshError) {
          setFailure(errorMessageKey(refreshError))
        }
      }
    } finally {
      setBusy(false)
    }
  }

  const recheck = async () => {
    if (team.state === 'unreachable') await checkNow()
    await refresh()
  }
  const text = copy[team.state]
  const requestedAt = team.requestedAt
    ? new Intl.DateTimeFormat(locale, { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(team.requestedAt))
    : ''

  return (
    <EntryPanel title={t(text.title)}>
      {workspace.status === 'ready' && <p className="team-entry-path">{workspace.workspace.sharedPath} {workspace.workspace.sharedPath && <CopyValueButton value={workspace.workspace.sharedPath} what="path" />}</p>}
      <p className="team-entry-notice" role="status">{t(text.body, { time: requestedAt })}</p>
      {team.state === 'pending' && team.application && (
        <>
          <dl className="team-application-device">
            <div><dt>{t('team.device.name')}</dt><dd>{team.application.deviceName}</dd></div>
            <div><dt>{t('team.device.user')}</dt><dd>{team.application.windowsUser}</dd></div>
            <div><dt>{t('team.application.name')}</dt><dd>{team.application.displayName}</dd></div>
            <div><dt>{t('team.application.status')}</dt><dd>{t('team.application.waiting')}</dd></div>
          </dl>
          <p className="team-help">{t('team.pending.autoOpen')}</p>
        </>
      )}
      {failure && !confirming && <p className="team-error" role="alert">{t(failure)}</p>}
      {canApply && (
        <form id="team-application" className="team-application" noValidate onSubmit={(event) => {
          event.preventDefault()
          if (!name.trim()) {
            setNameError(true)
            setSummary(true)
            nameInput.current?.focus()
            return
          }
          setSummary(false)
          void run(() => join(name.trim()))
        }}>
          {summary && nameError && <FormSummary labels={[t('team.application.name')]} />}
          <label className="team-field">
            {t('team.application.name')}
            <input ref={nameInput} value={name} maxLength={64} required disabled={busy} aria-invalid={nameError || undefined} aria-describedby={nameError ? 'team-application-name-error' : undefined}
              onChange={(event) => { setApplicationName(event.target.value); if (nameError) setNameError(!event.target.value.trim()) }}
              onBlur={() => setNameError(!name.trim())} />
            {nameError && <span id="team-application-name-error" className="team-error">{t('team.application.nameRequired')}</span>}
          </label>
          <p className="team-help">{t('team.application.help')}</p>
          {team.application && <dl className="team-application-device">
            <div><dt>{t('team.device.name')}</dt><dd>{team.application.deviceName}</dd></div>
            <div><dt>{t('team.device.user')}</dt><dd>{team.application.windowsUser}</dd></div>
          </dl>}
        </form>
      )}
      <div className="setup-actions" aria-busy={busy}>
        {team.state === 'noTeam' && (
          <button type="button" className="glass-button glass-button-primary" disabled={busy} onClick={() => { setFailure(undefined); setCreating(true) }}>
            {t('team.create')}
          </button>
        )}
        {canApply && (
          <button type="submit" form="team-application" className="glass-button glass-button-primary" disabled={busy}>
            {team.state === 'unrequested' ? t('team.request.send') : t('team.request.again')}
          </button>
        )}
        {(team.state === 'noTeam' || team.state === 'pending' || team.state === 'disabled' || team.state === 'unreachable') && (
          <button type="button" className="glass-button" onClick={() => void run(recheck)} disabled={busy}>
            {t(busy && !confirming ? 'shared.state.checking' : 'team.checkAgain')}
          </button>
        )}
        {team.state === 'pending' && <button type="button" className="glass-button" onClick={() => void signOut()}>{t('auth.signOut')}</button>}
        <Link className="team-entry-link" to="/setup" state={destination}>{t('shared.change')}</Link>
      </div>
      <LayerModal
        open={confirming}
        rootClassName="team-glass-modal"
        title={t('team.create.confirmTitle')}
        okText={t('team.create.confirmOk')}
        cancelText={t('common.cancel')}
        confirmLoading={busy}
        onCancel={() => { if (!busy) setCreating(false) }}
        onOk={() => { if (confirming) void run(create) }}
      >
        <p>{t('team.create.confirmBody')}</p>
        {failure && <p className="team-error" role="alert">{t(failure)}</p>}
      </LayerModal>
    </EntryPanel>
  )
}
