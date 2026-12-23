import { WidgetButton, Action } from '../../app/Action.tsx'
import { Input, Select } from 'antd'
import { SectionPanels } from '../../app/Choices.tsx'
import { LoadingSkeleton } from '../../app/LoadingSkeleton.tsx'
import { useEffect, useId, useRef, useState } from 'react'
import { errorMessageKey } from '../../api/errorMessages.ts'
import { LayerModal } from '../../app/Layers.tsx'
import {
  approveRequest, getMembers, getRequests, rejectRequest, removeMember, revokeDevice, updateMember,
  type DeviceView, type JoinRequest, type MemberView, type Role,
} from '../../api/team.ts'
import type { MessageKey } from '../../i18n/messages.ts'
import { useI18n } from '../../i18n/useI18n.ts'
import { useTeam } from './useTeam.ts'

const deviceStateText: Record<DeviceView['approvalState'], MessageKey> = {
  approved: 'team.device.approved',
  rejected: 'team.device.rejected',
  revoked: 'team.device.revoked',
}

type Decision =
  | { kind: 'approve' | 'reject'; request: JoinRequest }
  | { kind: 'revoke'; member: MemberView; device: DeviceView }
  | { kind: 'edit' | 'remove'; member: MemberView }

const roleKey = (role: Role) => role === 'admin' ? 'team.role.admin' : 'team.role.regular'
// A person always lands on the same one of six avatar tints.
const tintOf = (memberId: string) => [...memberId].reduce((sum, char) => (sum * 31 + char.charCodeAt(0)) % 6, 0)
const effectiveDevices = (member: MemberView) => member.enabled ? member.devices.filter((device) => device.approvalState === 'approved').length : 0

function MemberRow({ member, locked, onEdit, onRevoke }: {
  member: MemberView
  locked: boolean
  onEdit: () => void
  onRevoke: (device: DeviceView) => void
}) {
  const { t } = useI18n()
  const [expanded, setExpanded] = useState(false)
  const devicesId = useId()
  return (
    <li className="team-member">
      <div className="team-roster-row">
        <WidgetButton part="disclosure" className="team-person" aria-expanded={expanded} aria-controls={devicesId} onClick={() => setExpanded(!expanded)}>
          <svg className="team-chevron" viewBox="0 0 16 16" aria-hidden="true"><path d="m6 4 4 4-4 4" /></svg>
          <span className="team-person-icon" aria-hidden="true" data-tint={tintOf(member.memberId)}>
            {[...member.displayName.trim()][0]?.toUpperCase() ?? '?'}
          </span>
          <span className="team-row-text"><strong>{member.displayName}</strong>{member.nickname && <span>{member.nickname}</span>}</span>
        </WidgetButton>
        <span className="team-roster-role" data-admin={member.role === 'admin'}>{t(roleKey(member.role))}</span>
        <span className="team-member-status" data-enabled={member.enabled}>{t(member.enabled ? 'team.member.enabled' : 'team.member.disabled')}</span>
        <span className="team-active-devices">{t('team.device.count', { count: effectiveDevices(member) })}</span>
        <Action intent="utility" disabled={locked} aria-label={t('team.member.editName', { name: member.displayName })} onClick={onEdit}>{t('team.member.edit')}</Action>
      </div>
      <ul className="team-list team-devices" id={devicesId} hidden={!expanded} aria-label={t('team.col.devices')}>
        {member.devices.length === 0 && <li className="team-row">{t('team.device.empty')}</li>}
        {member.devices.map((device) => (
          <li key={device.deviceId + '/' + device.localAccountId} className="team-row">
            <span className="team-row-text"><strong>{device.deviceName}</strong>{device.windowsUser && <span>{device.windowsUser}</span>}</span>
            <span className="team-row-actions">
              <span className="team-device-state" data-state={member.enabled ? device.approvalState : undefined}>
                {t(!member.enabled && device.approvalState === 'approved' ? 'team.device.suspended' : deviceStateText[device.approvalState])}
              </span>
              {device.approvalState === 'approved' && (
                <Action intent="danger" className="team-danger" disabled={locked} onClick={() => onRevoke(device)}>{t('team.revoke')}</Action>
              )}
            </span>
          </li>
        ))}
      </ul>
    </li>
  )
}

export function TeamPage() {
  const [section, setSection] = useState('members')
  const { t, locale } = useI18n()
  const { refresh } = useTeam()
  const [requests, setRequests] = useState<JoinRequest[]>([])
  const [members, setMembers] = useState<MemberView[]>([])
  const [loading, setLoading] = useState(true)
  const [failure, setFailure] = useState<MessageKey>()
  const [decision, setDecision] = useState<Decision>()
  const [decisionOpen, setDecisionOpen] = useState(false)
  const [decisionError, setDecisionError] = useState<MessageKey>()
  const [mode, setMode] = useState<'new' | 'bind'>()
  const [bindTo, setBindTo] = useState<string>()
  const [role, setRole] = useState<Role>('member')
  const [displayName, setDisplayName] = useState('')
  const [nickname, setNickname] = useState('')
  const [enabled, setEnabled] = useState(true)
  const [reason, setReason] = useState('')
  const [confirmed, setConfirmed] = useState(false)
  const [searchOpen, setSearchOpen] = useState(false)
  const searchButton = useRef<HTMLButtonElement>(null)
  const [query, setQuery] = useState('')
  const [busy, setBusy] = useState(false)
  const [reloadKey, setReloadKey] = useState(0)
  const [saved, setSaved] = useState<MessageKey>()
  const format = new Intl.DateTimeFormat(locale, { dateStyle: 'medium', timeStyle: 'short' })

  useEffect(() => {
    let current = true
    Promise.all([getRequests(), getMembers()])
      .then(([pending, roster]) => {
        if (!current) return
        setRequests(pending)
        setMembers(roster.members.filter((member) => !member.removed))
        setFailure(undefined)
      })
      .catch((error: unknown) => { if (current) setFailure(errorMessageKey(error)) })
      .finally(() => { if (current) setLoading(false) })
    return () => { current = false }
  }, [reloadKey])

  const reload = () => {
    setLoading(true)
    setFailure(undefined)
    setReloadKey((key) => key + 1)
  }

  const openDecision = (next: Decision) => {
    setDecisionError(undefined)
    setSaved(undefined)
    setMode(undefined)
    setBindTo(undefined)
    const member = 'member' in next ? next.member : undefined
    setRole(member?.role ?? 'member')
    setDisplayName(member?.displayName ?? '')
    setNickname(member?.nickname ?? '')
    setEnabled(member?.enabled ?? true)
    setReason('')
    setConfirmed(false)
    setDecision(next)
    setDecisionOpen(true)
  }

  const valid = decision?.kind === 'approve' ? mode === 'new' || (mode === 'bind' && Boolean(bindTo))
    : decision?.kind === 'edit' ? Boolean(displayName.trim())
    : decision?.kind === 'remove' ? confirmed && Boolean(reason.trim()) : true

  const apply = async () => {
    if (!decision || busy || !valid) return
    setBusy(true)
    setDecisionError(undefined)
    try {
      switch (decision.kind) {
        case 'approve':
          await approveRequest(decision.request, mode === 'bind' && bindTo ? { memberId: bindTo } : { role })
          setSaved('team.approve.done')
          break
        case 'reject':
          await rejectRequest(decision.request)
          setSaved('team.reject.done')
          break
        case 'revoke':
          await revokeDevice(decision.device.deviceId, decision.device.localAccountId)
          setSaved('team.revoke.done')
          break
        case 'edit':
          await updateMember(decision.member.memberId, { displayName: displayName.trim(), nickname: nickname.trim(), role, enabled })
          setSaved('team.member.saved')
          break
        case 'remove':
          await removeMember(decision.member.memberId, reason.trim())
          setSaved('team.member.removed')
          break
      }
      setDecisionOpen(false)
      reload()
      void refresh().catch(() => {})
    } catch (error) {
      setDecisionError(errorMessageKey(error))
    } finally {
      setBusy(false)
    }
  }

  let decisionTitle = ''
  let decisionLabel: MessageKey = 'team.approve'
  switch (decision?.kind) {
    case 'approve': decisionTitle = t('team.approve.title', { name: decision.request.displayName }); break
    case 'reject': decisionTitle = t('team.reject.confirm'); decisionLabel = 'team.reject'; break
    case 'revoke': decisionTitle = t('team.revoke.confirm', { device: decision.device.deviceName }); decisionLabel = 'team.revoke'; break
    case 'edit': decisionTitle = t('team.member.editName', { name: decision.member.displayName }); decisionLabel = 'team.member.save'; break
    case 'remove': decisionTitle = t('team.member.removeName', { name: decision.member.displayName }); decisionLabel = 'team.member.remove'; break
  }
  const term = query.trim().toLocaleLowerCase()
  const filtered = members.filter((member) => [member.displayName, member.nickname, ...member.devices.flatMap((device) => [device.deviceName, device.windowsUser])]
    .some((value) => value?.toLocaleLowerCase().includes(term)))
  const locked = loading || Boolean(failure)
  const roleOptions = (['member', 'admin'] as const).map((value) => ({ value, label: t(roleKey(value)) }))
  const roleField = <div className="team-field">
    <label htmlFor="team-role">{t('team.col.role')}</label>
    <Select id="team-role" value={role} disabled={busy} options={roleOptions} onChange={setRole} />
  </div>

  return (
    <section className="team-page" aria-busy={loading}>
      <h1>{t('team.management')}</h1>
      <p className="team-help">{t('team.management.body')}</p>
      {saved && <p className="team-feedback" role="status">{t(saved)}</p>}
      {failure && <div className="team-feedback">
        <p className="team-error" role="alert">{t(failure)}</p>
        <Action intent="utility" onClick={reload}>{t('common.retry')}</Action>
      </div>}
      <SectionPanels scope="team" label={t('team.management')} value={section} onChange={setSection} items={[
        {
          key: 'members',
          label: t('team.membersDevices'),
          children: <>
            <div className="team-roster-toolbar">
              {(!loading || members.length > 0) && <span>{t('team.roster.summary', { count: filtered.length, devices: filtered.reduce((sum, member) => sum + effectiveDevices(member), 0) })}</span>}
              <div className="team-search" data-open={searchOpen || undefined}>
                <Action intent="icon" className="icon" aria-label={t('team.member.search')}
                  ref={searchButton} aria-expanded={searchOpen} onClick={() => setSearchOpen(true)}>
                  <svg className="team-search-icon" viewBox="0 0 20 20" aria-hidden="true"><circle cx="8" cy="8" r="5" /><path d="m12 12 4 4" /></svg>
                </Action>
                {searchOpen && <Input type="search" autoFocus allowClear aria-label={t('team.member.search')}
                  placeholder={t('team.member.search')} value={query} onChange={event => setQuery(event.target.value)}
                  onBlur={() => { if (!query) setSearchOpen(false) }}
                  onKeyDown={event => {
                    if (event.key !== 'Escape') return
                    if (query) setQuery('')
                    else {
                      setSearchOpen(false)
                      requestAnimationFrame(() => searchButton.current?.focus())
                    }
                  }} />}
              </div>
            </div>
            <div className="team-card team-roster">
              <div aria-hidden="true" className="team-roster-row team-roster-head">
                <span>{t('team.col.name')}</span><span>{t('team.col.role')}</span><span>{t('team.col.status')}</span><span>{t('team.col.activeDevices')}</span><span>{t('team.col.actions')}</span>
              </div>
              {loading && members.length === 0 && <div className="team-roster-loading"><LoadingSkeleton variant="table" /></div>}
              {!locked && filtered.length === 0 && <p className="team-empty">{t('team.member.empty')}</p>}
              <ul className="team-list">
                {filtered.map((member) => <MemberRow key={member.memberId} member={member} locked={locked}
                  onEdit={() => openDecision({ kind: 'edit', member })}
                  onRevoke={(device) => openDecision({ kind: 'revoke', member, device })} />)}
              </ul>
            </div>
          </>,
        },
        {
          key: 'requests',
          label: t('team.requests') + (requests.length ? ' · ' + requests.length : ''),
          children: <section className="team-card" aria-label={t('team.requests')}>
            {loading && requests.length === 0 && <LoadingSkeleton />}
            {!locked && requests.length === 0 && <p className="team-help" role="status">{t('team.requests.empty')}</p>}
            <ul className="team-list">
              {requests.map((request) => (
                <li key={request.key} className="team-row">
                  <div className="team-row-text">
                    <strong>{request.displayName}</strong>
                    <span>{request.deviceName} · {request.windowsUser}</span>
                    <time dateTime={request.requestedAt}>{format.format(new Date(request.requestedAt))}</time>
                  </div>
                  <div className="team-row-actions">
                    <Action intent="danger" className="team-danger" disabled={locked} onClick={() => openDecision({ kind: 'reject', request })}>{t('team.reject')}</Action>
                    <Action intent="primary" disabled={locked} onClick={() => openDecision({ kind: 'approve', request })}>{t('team.approve')}</Action>
                  </div>
                </li>
              ))}
            </ul>
          </section>,
        },
      ]} />
      <LayerModal open={decisionOpen} rootClassName="team-glass-modal" title={decisionTitle} okText={t(decisionLabel)}
        cancelText={t('common.cancel')} confirmLoading={busy}
        okButtonProps={{ disabled: !valid, danger: decision?.kind === 'revoke' || decision?.kind === 'reject' || decision?.kind === 'remove' }}
        onCancel={() => { if (!busy) setDecisionOpen(false) }} onOk={() => void apply()}>
        {decision?.kind === 'approve' && <>
          <p className="team-help">{decision.request.deviceName} · {decision.request.windowsUser}</p>
          <fieldset className="team-approval-modes">
            <legend>{t('team.approve.mode')}</legend>
            <label><input type="radio" name="team-approval-mode" checked={mode === 'new'} disabled={busy} onChange={() => setMode('new')} />{t('team.approve.new')}</label>
            <label><input type="radio" name="team-approval-mode" checked={mode === 'bind'} disabled={busy} onChange={() => setMode('bind')} />{t('team.approve.bind')}</label>
          </fieldset>
          {mode === 'new' && roleField}
          {mode === 'bind' && <div className="team-field">
            <label htmlFor="bind-member">{t('team.approve.existing')}</label>
            <Select id="bind-member" value={bindTo} disabled={busy} onChange={setBindTo}
              options={members.filter((member) => member.enabled).map((member) => ({
                value: member.memberId,
                label: `${member.displayName} · ${t(roleKey(member.role))} · ${member.memberId.slice(-6)}`,
              }))} />
            <p className="team-help">{t('team.approve.keep')}</p>
          </div>}
        </>}
        {decision?.kind === 'reject' && <p>{decision.request.displayName} · {decision.request.deviceName}</p>}
        {decision?.kind === 'revoke' && <p>{t('team.revoke.body', { name: decision.member.displayName })}</p>}
        {decision?.kind === 'edit' && <>
          <label className="team-field">{t('team.col.name')}<Input value={displayName} onChange={(event) => setDisplayName(event.target.value)} maxLength={64} disabled={busy} /></label>
          <label className="team-field">{t('team.member.nickname')}<Input value={nickname} onChange={(event) => setNickname(event.target.value)} maxLength={64} disabled={busy} /></label>
          {roleField}
          <label className="team-field team-checkbox"><input type="checkbox" checked={enabled} disabled={busy} onChange={(event) => setEnabled(event.target.checked)} />{t('team.member.enabled')}</label>
          <p className="team-help">{t('team.member.disableHelp')}</p>
          {decision.member.role === 'member' && <details className="team-more">
            <summary>{t('team.member.more')}</summary>
            <Action intent="danger" className="team-danger" disabled={busy} onClick={() => openDecision({ kind: 'remove', member: decision.member })}>{t('team.member.remove')}</Action>
          </details>}
        </>}
        {decision?.kind === 'remove' && <>
          <p>{t('team.member.removeBody')}</p>
          <label className="team-field">{t('team.member.reason')}<Input value={reason} onChange={(event) => setReason(event.target.value)} maxLength={500} disabled={busy} /></label>
          <label className="team-field team-checkbox"><input type="checkbox" checked={confirmed} disabled={busy} onChange={(event) => setConfirmed(event.target.checked)} />{t('team.member.confirmRemove')}</label>
        </>}
        {decisionError && <p className="team-error" role="alert">{t(decisionError)}</p>}
      </LayerModal>
    </section>
  )
}
