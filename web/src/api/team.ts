import { apiFetch, postJson } from './client.ts'

export type TeamStateName = 'noWorkspace' | 'noTeam' | 'unrequested' | 'pending' | 'approved' | 'rejected' | 'revoked' | 'disabled' | 'removed' | 'unreachable'
export type Role = 'admin' | 'member'

export interface TeamStatus {
  state: TeamStateName
  deviceId: string
  memberId: string | null
  displayName: string | null
  role: Role | null
  offline: boolean
  requestedAt: string | null
  application?: { displayName: string; deviceName: string; windowsUser: string } | null
}

export interface JoinRequest {
  deviceId: string
  localAccountId: string
  windowsSid: string
  windowsUser: string
  deviceName: string
  displayName: string
  requestedAt: string
  key: string
  requestId?: string | null
}

export interface DeviceView {
  deviceId: string
  localAccountId: string
  deviceName: string
  approvalState: 'approved' | 'rejected' | 'revoked'
  decidedAt: string
  windowsUser?: string | null
}

export interface MemberView {
  memberId: string
  displayName: string
  role: Role
  enabled: boolean
  devices: DeviceView[]
  nickname?: string | null
  removed?: boolean
}

export interface Members {
  version: number
  members: MemberView[]
}

export const getTeam = (signal?: AbortSignal) => apiFetch<TeamStatus>('/api/team', { signal })
export const createTeam = () => postJson<TeamStatus>('/api/team/create')
export const joinTeam = (displayName: string) => postJson<TeamStatus>('/api/team/join', { displayName })
export const getMembers = () => apiFetch<Members>('/api/team/members')
export const getRequests = () => apiFetch<JoinRequest[]>('/api/team/requests')
export const approveRequest = (request: JoinRequest, decision: { memberId: string } | { role: Role }) =>
  postJson<void>(`/api/team/requests/${request.key}/approve`, { ...decision, requestId: request.requestId })
export const rejectRequest = (request: JoinRequest) => postJson<void>(
  `/api/team/requests/${request.key}/reject${request.requestId ? `?requestId=${encodeURIComponent(request.requestId)}` : ''}`,
)
export const revokeDevice = (deviceId: string, localAccountId: string) =>
  postJson<void>(`/api/team/devices/${deviceId}/${localAccountId}/revoke`)
export const updateMember = (memberId: string, fields: Pick<MemberView, 'displayName' | 'nickname' | 'role' | 'enabled'>) =>
  postJson<void>(`/api/team/members/${memberId}`, fields)
export const removeMember = (memberId: string, reason: string) =>
  postJson<void>(`/api/team/members/${memberId}/remove`, { reason, confirmed: true })
