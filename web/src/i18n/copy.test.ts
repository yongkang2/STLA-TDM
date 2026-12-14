import { describe, expect, it } from 'vitest'
import en from './en-US.json'
import zh from './zh-CN.json'

const english = en as Record<string, string>
const chinese = zh as Record<string, string>
const placeholders = (text: string) => (text.match(/\{\w+\}/g) ?? []).sort()

// Interface copy block B3 (VD-049 to VD-053).
describe('interface copy rules', () => {
  it('keeps both languages on the same keys and placeholders', () => {
    expect(Object.keys(chinese).sort()).toEqual(Object.keys(english).sort())
    for (const key of Object.keys(english)) expect(placeholders(chinese[key]), key).toEqual(placeholders(english[key]))
  })

  it('uses one term set: shared drive and this computer, never 本机 or 共享目录', () => {
    for (const [key, value] of Object.entries(chinese)) {
      expect(value, key).not.toMatch(/本机|共享目录/)
    }
  })

  it('drops needless possessives', () => {
    for (const [key, value] of Object.entries(chinese)) expect(value, key).not.toContain('你的')
    for (const [key, value] of Object.entries(english)) expect(value, key).not.toMatch(/\b[Yy]our (?!administrator)/)
  })

  it('writes English labels in sentence case and Chinese button words without end punctuation', () => {
    for (const [key, value] of Object.entries(english)) {
      if (/^[A-Z][a-z]+( [A-Z][a-z]+)+$/.test(value)) expect.fail(`${key} is Title Case: ${value}`)
    }
    for (const key of ['common.save', 'common.cancel', 'common.continue', 'common.next', 'common.done']) {
      if (chinese[key]) expect(chinese[key], key).not.toMatch(/[。，；：！？.]$/)
    }
  })

  it('never reports a bare invalid value', () => {
    expect(english['error.field-invalid']).not.toMatch(/\binvalid\b|not valid/i)
    expect(chinese['error.field-invalid']).not.toBe('该值无效。')
  })
})
