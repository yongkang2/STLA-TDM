import { apiFetch, postJson } from './client.ts'

export interface ComputerDetails {
  computerName: string
  windowsUser: string
  dataPath: string
  version: string
}

export function getComputer(signal?: AbortSignal): Promise<ComputerDetails> {
  return apiFetch<ComputerDetails>('/api/computer', { signal })
}

export function openDataLocation(): Promise<void> {
  return postJson<void>('/api/computer/open-data')
}
