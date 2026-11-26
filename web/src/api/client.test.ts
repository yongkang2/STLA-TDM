import { afterEach, describe, expect, it, vi } from 'vitest'
import { ApiError, apiFetch } from './client.ts'

function stubFetch(result: Response | { rejectWith: unknown }) {
  vi.stubGlobal('fetch', vi.fn(() => ('rejectWith' in result ? Promise.reject(result.rejectWith) : Promise.resolve(result))))
}

afterEach(() => vi.unstubAllGlobals())

describe('apiFetch', () => {
  it('returns parsed JSON on success', async () => {
    stubFetch(Response.json({ ok: 1 }))

    expect(await apiFetch('/api/x')).toEqual({ ok: 1 })
  })

  it('maps a stable server error code and keeps the server message', async () => {
    stubFetch(Response.json({ code: 'version-conflict', message: 'Newer version exists' }, { status: 409 }))

    const error = await apiFetch('/api/x').catch((e: unknown) => e)

    expect(error).toBeInstanceOf(ApiError)
    expect(error).toMatchObject({ code: 'version-conflict', status: 409, message: 'Newer version exists' })
  })

  it('falls back to a default message for unknown codes and non-JSON bodies', async () => {
    stubFetch(new Response('<html>', { status: 500 }))

    const error = await apiFetch('/api/x').catch((e: unknown) => e)

    expect(error).toMatchObject({ code: 'unknown', status: 500 })
  })

  it('reports an unreachable local service', async () => {
    stubFetch({ rejectWith: new TypeError('Failed to fetch') })

    await expect(apiFetch('/api/x')).rejects.toMatchObject({ code: 'unavailable', status: 0 })
  })

  it('rethrows aborts untouched', async () => {
    const controller = new AbortController()
    controller.abort()
    stubFetch({ rejectWith: new DOMException('aborted', 'AbortError') })

    await expect(apiFetch('/api/x', { signal: controller.signal })).rejects.toMatchObject({ name: 'AbortError' })
  })
})
