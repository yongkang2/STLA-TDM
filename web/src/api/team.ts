import { apiFetch, postJson } from './client.ts'

export type TeamStateName = 'noWorkspace' | 'noTeam' | 'unrequested' | 'pending' | 'approved' | 'rejected' | 'revoked' | 'unreachable'
export type Role = 'admin' | 'member'

export interface TeamStatus {
  state: TeamStateName
  deviceId: string
  memberId: string | null
  displayName: string | null
  role: Role | null
  offline: boolean
  requestedAt: string | null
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
}

export interface DeviceView {
  deviceId: string
  localAccountId: string
  deviceName: string
  approvalState: 'approved' | 'rejected' | 'revoked'
  decidedAt: string
}

export interface MemberView {
  memberId: string
  displayName: string
  role: Role
  enabled: boolean
  devices: DeviceView[]
}

export interface Members {
  version: number
  members: MemberView[]
}

export const getTeam = (signal?: AbortSignal) => apiFetch<TeamStatus>('/api/team', { signal })
export const createTeam = () => postJson<TeamStatus>('/api/team/create')
export const joinTeam = () => postJson<TeamStatus>('/api/team/join')
export const getMembers = () => apiFetch<Members>('/api/team/members')
export const getRequests = () => apiFetch<JoinRequest[]>('/api/team/requests')
export const approveRequest = (key: string, memberId?: string) =>
  postJson<void>(`/api/team/requests/${key}/approve`, memberId ? { memberId } : {})
export const rejectRequest = (key: string) => postJson<void>(`/api/team/requests/${key}/reject`)
export const revokeDevice = (deviceId: string, localAccountId: string) =>
  postJson<void>(`/api/team/devices/${deviceId}/${localAccountId}/revoke`)
