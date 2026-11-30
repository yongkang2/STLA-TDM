import { Alert, Button, Modal, Select, Table, Tag } from 'antd'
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

export function TeamPage() {
  const { t, locale } = useI18n()
  const [requests, setRequests] = useState<JoinRequest[]>([])
  const [members, setMembers] = useState<MemberView[]>([])
  const [loading, setLoading] = useState(true)
  const [failure, setFailure] = useState<string>()
  const [approving, setApproving] = useState<JoinRequest>()
  const [approveOpen, setApproveOpen] = useState(false)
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
        if (current) setFailure(t(errorMessageKey(error)))
      })
      .finally(() => {
        if (current) setLoading(false)
      })
    return () => {
      current = false
    }
  }, [reloadKey, t])

  const act = async (action: () => Promise<void>) => {
    setBusy(true)
    try {
      await action()
      setReloadKey((key) => key + 1)
    } catch (error) {
      setFailure(t(errorMessageKey(error)))
    } finally {
      setBusy(false)
    }
  }

  const confirmReject = (request: JoinRequest) =>
    Modal.confirm({
      title: t('team.reject.confirm'),
      content: `${request.displayName} · ${request.deviceName}`,
      okText: t('team.reject'),
      okButtonProps: { danger: true },
      cancelText: t('common.cancel'),
      onOk: () => act(() => rejectRequest(request.key)),
    })

  const confirmRevoke = (member: MemberView, device: DeviceView) =>
    Modal.confirm({
      title: t('team.revoke.confirm', { device: device.deviceName }),
      content: t('team.revoke.body', { name: member.displayName }),
      okText: t('team.revoke'),
      okButtonProps: { danger: true },
      cancelText: t('common.cancel'),
      onOk: () => act(() => revokeDevice(device.deviceId, device.localAccountId)),
    })

  return (
    <section>
      <h1 tabIndex={-1}>{t('team.title')}</h1>
      {failure && <Alert type="error" showIcon title={failure} role="alert" style={{ marginBottom: 16 }} />}

      <h2>{t('team.requests')}</h2>
      <Table<JoinRequest>
        rowKey="key"
        loading={loading}
        pagination={false}
        dataSource={requests}
        locale={{ emptyText: t('team.requests.empty') }}
        columns={[
          { title: t('team.col.name'), dataIndex: 'displayName' },
          { title: t('team.col.device'), dataIndex: 'deviceName' },
          { title: t('team.col.windowsUser'), dataIndex: 'windowsUser' },
          { title: t('team.col.requested'), dataIndex: 'requestedAt', render: (value: string) => format(value) },
          {
            title: t('team.col.actions'),
            render: (_: unknown, request) => (
              <>
                <Button type="link" onClick={() => { setApproving(request); setBindTo(undefined); setApproveOpen(true) }}>
                  {t('team.approve')}
                </Button>
                <Button type="link" danger onClick={() => confirmReject(request)}>
                  {t('team.reject')}
                </Button>
              </>
            ),
          },
        ]}
      />

      <h2 style={{ marginTop: 32 }}>{t('team.members')}</h2>
      <Table<MemberView>
        rowKey="memberId"
        loading={loading}
        pagination={false}
        dataSource={members}
        columns={[
          { title: t('team.col.name'), dataIndex: 'displayName' },
          { title: t('team.col.role'), dataIndex: 'role', render: (role: MemberView['role']) => t(role === 'admin' ? 'team.role.admin' : 'team.role.member') },
          {
            title: t('team.col.devices'),
            render: (_: unknown, member) =>
              member.devices.map((device) => (
                <div key={`${device.deviceId}${device.localAccountId}`} className="device-row">
                  <span>{device.deviceName}</span>
                  <Tag color={device.approvalState === 'approved' ? 'green' : 'default'}>{t(deviceStateText[device.approvalState])}</Tag>
                  {device.approvalState === 'approved' && (
                    <Button type="link" danger size="small" onClick={() => confirmRevoke(member, device)}>
                      {t('team.revoke')}
                    </Button>
                  )}
                </div>
              )),
          },
        ]}
      />

      <LayerModal
        open={approveOpen}
        title={approving ? t('team.approve.title', { name: approving.displayName }) : ''}
        okText={t('team.approve')}
        cancelText={t('common.cancel')}
        confirmLoading={busy}
        onCancel={() => setApproveOpen(false)}
        onOk={() => {
          if (!approving) return
          void act(() => approveRequest(approving.key, bindTo)).then(() => setApproveOpen(false))
        }}
      >
        <label htmlFor="bind-member">{t('team.approve.bind')}</label>
        <Select
          id="bind-member"
          style={{ width: '100%', margin: '8px 0' }}
          value={bindTo ?? ''}
          onChange={(value: string) => setBindTo(value || undefined)}
          options={[
            { value: '', label: t('team.approve.new') },
            ...members.filter((m) => m.enabled).map((m) => ({ value: m.memberId, label: m.displayName })),
          ]}
        />
        <p className="setup-intro">{t('team.approve.help')}</p>
      </LayerModal>
    </section>
  )
}
