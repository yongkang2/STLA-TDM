import { apiFetch } from './client.ts'

export interface HealthResponse {
  product: string
  version: string
}

export function getHealth(signal?: AbortSignal): Promise<HealthResponse> {
  return apiFetch<HealthResponse>('/api/health', { signal })
}
