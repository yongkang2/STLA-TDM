import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react'
import { flushSync } from 'react-dom'
import { languageFadeMs, reducedMotion } from '../app/motion.ts'
import { I18nContext, type I18nValue } from './context.ts'
import { detectLocale, readStoredLocale, storeLocale, translate, type Locale } from './messages.ts'

export function I18nProvider({ children }: { children: ReactNode }) {
  const [locale, setLocaleState] = useState<Locale>(() => readStoredLocale() ?? detectLocale(navigator.languages))

  useEffect(() => {
    document.documentElement.lang = locale
  }, [locale])

  const setLocale = useCallback((next: Locale) => {
    storeLocale(next)
    const root = document.getElementById('root')
    if (reducedMotion() || !root?.animate) {
      setLocaleState(next)
      return
    }
    // The text changes while the page is invisible: 60 ms out, swap, 60 ms in (VD-039).
    const out = root.animate([{ opacity: 1 }, { opacity: 0 }], { duration: languageFadeMs, easing: 'linear', fill: 'forwards' })
    out.onfinish = () => {
      flushSync(() => setLocaleState(next))
      out.cancel()
      root.animate([{ opacity: 0 }, { opacity: 1 }], { duration: languageFadeMs, easing: 'linear' })
    }
  }, [])

  const value = useMemo<I18nValue>(
    () => ({ locale, setLocale, t: (key, params) => translate(locale, key, params) }),
    [locale, setLocale],
  )

  return <I18nContext value={value}>{children}</I18nContext>
}
