import { Select, Spin } from 'antd'
import { useEffect, useState } from 'react'
import { errorMessageKey } from '../../api/errorMessages.ts'
import { LayerModal } from '../../app/Layers.tsx'
import {
  approveRequest,
  getMembers,
  getRequests,
  rejectRequest,
  revokeDevice,
  type DeviceView,
  type JoinRequest,
  type MemberView,
} from '../../api/team.ts'
import type { MessageKey } from '../../i18n/messages.ts'
import { useI18n } from '../../i18n/useI18n.ts'

const deviceStateText: Record<DeviceView['approvalState'], MessageKey> = {
  approved: 'team.device.approved',
  rejected: 'team.device.rejected',
  revoked: 'team.device.revoked',
}

type Decision =
  | { kind: 'approve' | 'reject'; request: JoinRequest }
  | { kind: 'revoke'; member: MemberView; device: DeviceView }

export function TeamPage() {
  const { t, locale } = useI18n()
  const [requests, setRequests] = useState<JoinRequest[]>([])
  const [members, setMembers] = useState<MemberView[]>([])
  const [loading, setLoading] = useState(true)
  const [failure, setFailure] = useState<MessageKey>()
  const [decision, setDecision] = useState<Decision>()
  const [decisionOpen, setDecisionOpen] = useState(false)
  const [decisionError, setDecisionError] = useState<MessageKey>()
  const [bindTo, setBindTo] = useState<string>()
  const [busy, setBusy] = useState(false)
  const [reloadKey, setReloadKey] = useState(0)

  const format = (value: string) => new Intl.DateTimeFormat(locale, { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(value))

  useEffect(() => {
    let current = true
    Promise.all([getRequests(), getMembers()])
      .then(([pending, roster]) => {
        if (!current) return
        setRequests(pending)
        setMembers(roster.members)
        setFailure(undefined)
      })
      .catch((error: unknown) => {
        if (current) setFailure(errorMessageKey(error))
      })
      .finally(() => {
        if (current) setLoading(false)
      })
    return () => {
      current = false
    }
  }, [reloadKey])

  const reload = () => {
    setLoading(true)
    setFailure(undefined)
    setReloadKey((key) => key + 1)
  }
  const openDecision = (next: Decision) => {
    setDecisionError(undefined)
    setBindTo(undefined)
    setDecision(next)
    setDecisionOpen(true)
  }
  const apply = async () => {
    if (!decision || busy) return
    setBusy(true)
    setDecisionError(undefined)
    try {
      if (decision.kind === 'revoke') await revokeDevice(decision.device.deviceId, decision.device.localAccountId)
      else if (decision.kind === 'approve') await approveRequest(decision.request.key, bindTo)
      else await rejectRequest(decision.request.key)
      setDecisionOpen(false)
      reload()
    } catch (error) {
      setDecisionError(errorMessageKey(error))
    } finally {
      setBusy(false)
    }
  }

  const decisionTitle = decision?.kind === 'approve'
    ? t('team.approve.title', { name: decision.request.displayName })
    : decision?.kind === 'reject'
      ? t('team.reject.confirm')
      : decision?.kind === 'revoke' ? t('team.revoke.confirm', { device: decision.device.deviceName }) : ''
  const decisionLabel = decision?.kind === 'revoke' ? 'team.revoke' : decision?.kind === 'reject' ? 'team.reject' : 'team.approve'

  return (
    <section className="team-page">
      <h1>{t('nav.team')}</h1>
      {failure && (
        <div className="team-feedback">
          <p className="team-error" role="alert">{t(failure)}</p>
          <button type="button" className="glass-button" onClick={reload}>{t('common.retry')}</button>
        </div>
      )}
      <div className="team-panels" aria-busy={loading}>
        {loading && <Spin aria-label={t('common.loading')} />}
        <section className="team-card" aria-labelledby="team-requests-title">
          <h2 id="team-requests-title">{t('team.requests')}</h2>
          {!loading && !failure && requests.length === 0 && <p className="team-help" role="status">{t('team.requests.empty')}</p>}
          <ul className="team-list">
            {requests.map((request) => (
              <li key={request.key} className="team-row">
                <div className="team-row-text">
                  <strong>{request.displayName}</strong>
                  <span>{request.deviceName} · {request.windowsUser}</span>
                  <time dateTime={request.requestedAt}>{format(request.requestedAt)}</time>
                </div>
                <div className="team-row-actions">
                  <button type="button" className="glass-button" disabled={loading || Boolean(failure)} onClick={() => openDecision({ kind: 'approve', request })}>{t('team.approve')}</button>
                  <button type="button" className="glass-button team-danger" disabled={loading || Boolean(failure)} onClick={() => openDecision({ kind: 'reject', request })}>{t('team.reject')}</button>
                </div>
              </li>
            ))}
          </ul>
        </section>

        <section className="team-card" aria-labelledby="team-members-title">
          <h2 id="team-members-title">{t('team.members')}</h2>
          <ul className="team-list">
            {members.map((member) => (
              <li key={member.memberId} className="team-member">
                <div className="team-row-text">
                  <strong>{member.displayName}</strong>
                  <span>{t(member.role === 'admin' ? 'team.role.admin' : 'team.role.member')}</span>
                </div>
                <ul className="team-list team-devices" aria-label={t('team.col.devices')}>
                  {member.devices.map((device) => (
                    <li className="team-row" key={device.deviceId + '/' + device.localAccountId}>
                      <span>{device.deviceName}</span>
                      <div className="team-row-actions">
                        <span className="team-device-state" data-state={device.approvalState}>{t(deviceStateText[device.approvalState])}</span>
                        {device.approvalState === 'approved' && (
                          <button type="button" className="glass-button team-danger" disabled={loading || Boolean(failure)} onClick={() => openDecision({ kind: 'revoke', member, device })}>{t('team.revoke')}</button>
                        )}
                      </div>
                    </li>
                  ))}
                </ul>
              </li>
            ))}
          </ul>
        </section>
      </div>

      <LayerModal
        open={decisionOpen}
        rootClassName="team-glass-modal"
        title={decisionTitle}
        okText={t(decisionLabel)}
        okButtonProps={{ danger: decision?.kind === 'revoke' || decision?.kind === 'reject' }}
        cancelText={t('common.cancel')}
        confirmLoading={busy}
        onCancel={() => { if (!busy) setDecisionOpen(false) }}
        onOk={() => void apply()}
      >
        {decision?.kind === 'approve' && (
          <>
            <label htmlFor="bind-member">{t('team.approve.bind')}</label>
            <Select
              id="bind-member"
              className="team-bind"
              value={bindTo ?? ''}
              disabled={busy}
              onChange={(value: string) => setBindTo(value || undefined)}
              options={[
                { value: '', label: t('team.approve.new') },
                ...members.filter((member) => member.enabled).map((member) => ({ value: member.memberId, label: member.displayName })),
              ]}
            />
            <p className="team-help">{t('team.approve.help')}</p>
          </>
        )}
        {decision?.kind === 'reject' && <p>{decision.request.displayName} · {decision.request.deviceName}</p>}
        {decision?.kind === 'revoke' && <p>{t('team.revoke.body', { name: decision.member.displayName })}</p>}
        {decisionError && <p className="team-error" role="alert">{t(decisionError)}</p>}
      </LayerModal>
    </section>
  )
}
