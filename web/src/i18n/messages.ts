import enUS from './en-US.json'
import zhCN from './zh-CN.json'

export type Locale = 'zh-CN' | 'en-US'
export type MessageKey = keyof typeof enUS
export type MessageParams = Record<string, string | number>

// en-US is the source language; the annotation makes a missing zh-CN key a compile error.
const zhMessages: Record<MessageKey, string> = zhCN
export const messages: Record<Locale, Record<MessageKey, string>> = { 'en-US': enUS, 'zh-CN': zhMessages }

export const localeStorageKey = 'stla-tdm-locale'

export function isLocale(value: unknown): value is Locale {
  return value === 'zh-CN' || value === 'en-US'
}

export function detectLocale(languages: readonly string[]): Locale {
  return languages[0]?.toLowerCase().startsWith('zh') ? 'zh-CN' : 'en-US'
}

export function readStoredLocale(): Locale | undefined {
  try {
    const value = localStorage.getItem(localeStorageKey)
    return isLocale(value) ? value : undefined
  } catch {
    return undefined
  }
}

export function storeLocale(locale: Locale) {
  try {
    localStorage.setItem(localeStorageKey, locale)
  } catch {
    // Storage can be unavailable; the choice then lasts for this page only.
  }
}

export function translate(locale: Locale, key: MessageKey, params?: MessageParams): string {
  let text = messages[locale][key] ?? messages['en-US'][key]
  if (text === undefined) {
    if (import.meta.env.DEV) console.warn(`Missing UI string: ${key}`)
    return key
  }
  if (params) {
    for (const [name, value] of Object.entries(params)) text = text.replaceAll(`{${name}}`, String(value))
  }
  return text
}
