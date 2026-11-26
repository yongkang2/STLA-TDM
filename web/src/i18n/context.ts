import { createContext } from 'react'
import type { Locale, MessageKey, MessageParams } from './messages.ts'

export interface I18nValue {
  locale: Locale
  setLocale: (locale: Locale) => void
  t: (key: MessageKey, params?: MessageParams) => string
}

export const I18nContext = createContext<I18nValue | undefined>(undefined)
