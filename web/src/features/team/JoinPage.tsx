import { Alert, Button, Modal } from 'antd'
import { useState } from 'react'
import { Navigate } from 'react-router'
import { errorMessageKey } from '../../api/errorMessages.ts'
import type { MessageKey } from '../../i18n/messages.ts'
import { useI18n } from '../../i18n/useI18n.ts'
import { useTeam } from './useTeam.ts'

// Where a computer waits until an administrator has approved it.
export function JoinPage() {
  const { t, locale } = useI18n()
  const { state, refresh, create, join } = useTeam()
  const [busy, setBusy] = useState(false)
  const [failure, setFailure] = useState<string>()

  if (state.status !== 'ready') return null
  const { team } = state
  if (team.state === 'approved') return <Navigate to="/experiments" replace />
  if (team.state === 'noWorkspace') return <Navigate to="/setup" replace />

  const run = async (action: () => Promise<void>) => {
    setBusy(true)
    setFailure(undefined)
    try {
      await action()
    } catch (error) {
      setFailure(t(errorMessageKey(error)))
    } finally {
      setBusy(false)
    }
  }

  const confirmCreate = () =>
    Modal.confirm({
      title: t('team.create.confirmTitle'),
      content: t('team.create.confirmBody'),
      okText: t('team.create.confirmOk'),
      cancelText: t('common.cancel'),
      onOk: () => run(create),
    })

  const copy: Record<string, { title: MessageKey; body: MessageKey }> = {
    noTeam: { title: 'team.noTeam.title', body: 'team.noTeam.body' },
    unrequested: { title: 'team.request.title', body: 'team.request.body' },
    pending: { title: 'team.pending.title', body: 'team.pending.body' },
    rejected: { title: 'team.rejected.title', body: 'team.rejected.body' },
    revoked: { title: 'team.revoked.title', body: 'team.revoked.body' },
    unreachable: { title: 'team.unreachable.title', body: 'team.unreachable.body' },
  }
  const text = copy[team.state] ?? copy.unreachable!
  const requestedAt = team.requestedAt
    ? new Intl.DateTimeFormat(locale, { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(team.requestedAt))
    : ''

  return (
    <section className="setup">
      <h1 tabIndex={-1}>{t(text.title)}</h1>
      <p className="setup-intro">{t(text.body, { time: requestedAt })}</p>
      {failure && <Alert type="error" showIcon title={failure} role="alert" />}
      <div className="setup-actions">
        {team.state === 'noTeam' && (
          <Button type="primary" onClick={confirmCreate} loading={busy}>
            {t('team.create')}
          </Button>
        )}
        {(team.state === 'unrequested' || team.state === 'rejected' || team.state === 'revoked') && (
          <Button type="primary" onClick={() => void run(join)} loading={busy}>
            {team.state === 'unrequested' ? t('team.request.send') : t('team.request.again')}
          </Button>
        )}
        {(team.state === 'noTeam' || team.state === 'pending' || team.state === 'unreachable') && (
          <Button onClick={() => void run(refresh)} loading={busy && team.state !== 'noTeam'}>
            {t('team.checkAgain')}
          </Button>
        )}
      </div>
    </section>
  )
}
