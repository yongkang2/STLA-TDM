export interface HealthResponse {
  product: string
  version: string
}

export async function getHealth(signal?: AbortSignal): Promise<HealthResponse> {
  const response = await fetch('/api/health', { signal })
  if (!response.ok) {
    throw new Error(`本机服务返回 ${response.status}`)
  }
  return (await response.json()) as HealthResponse
}
