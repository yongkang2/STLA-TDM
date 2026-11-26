import { apiFetch } from './client.ts'

// While the program cannot open its local data it answers with a recovery notice, and the page shows the recovery screen.
export interface HealthResponse {
  product: string
  version: string
  recovery?: { code: string; message: string }
}

export function getHealth(signal?: AbortSignal): Promise<HealthResponse> {
  return apiFetch<HealthResponse>('/api/health', { signal })
}
