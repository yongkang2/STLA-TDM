import { afterEach, expect, it, vi } from 'vitest'
import { apiFetch } from './client.ts'
import { serverErrorCodes } from './errorCodes.generated.ts'
import { errorMessageKey } from './errorMessages.ts'
import { messages } from '../i18n/messages.ts'

afterEach(() => vi.unstubAllGlobals())

it('preserves every server error through parsing and both translations', async () => {
  for (const code of [...serverErrorCodes, 'future-code']) {
    vi.stubGlobal('fetch', async () => Response.json({ code }, { status: 403 }))
    const error = await apiFetch('/synthetic').catch((e: unknown) => e)
    const key = errorMessageKey(error)
    expect(key).toBe('error.' + (code === 'future-code' ? 'unknown' : code))
    for (const locale of Object.values(messages)) expect(locale[key].trim()).not.toBe('')
  }
})
