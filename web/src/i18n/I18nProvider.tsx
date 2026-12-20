import { useCallback, useLayoutEffect, useMemo, useState, type ReactNode } from 'react'
import { reducedMotion } from '../app/motion.ts'
import { I18nContext, type I18nValue } from './context.ts'
import { detectLocale, readStoredLocale, storeLocale, translate, type Locale } from './messages.ts'

export function I18nProvider({ children }: { children: ReactNode }) {
  const [locale, setLocaleState] = useState<Locale>(() => readStoredLocale() ?? detectLocale(navigator.languages))

  useLayoutEffect(() => {
    const html = document.documentElement
    const previous = html.lang
    html.lang = locale
    if (!previous || previous === locale || reducedMotion()) return
    // Restrict language feedback to labels. Do not composite the shell, editable values or scrolling rows.
    const labels = document.querySelectorAll('.workspace-language span, .navigation-label, .crumb-destination, #auth-title, .login-field label, .calendar-title, .calendar-weekdays, .ledger-toolbar h2, .settings-pane-tab, .overview h2')
    const animations = Array.from(labels, label => label.animate?.(
      [{ opacity: .64 }, { opacity: 1 }], { duration: 140, easing: 'ease-out' },
    ))
    return () => animations.forEach(animation => animation?.cancel())
  }, [locale])

  const setLocale = useCallback((next: Locale) => {
    storeLocale(next)
    setLocaleState(next)
  }, [])

  const value = useMemo<I18nValue>(
    () => ({ locale, setLocale, t: (key, params) => translate(locale, key, params) }),
    [locale, setLocale],
  )

  return <I18nContext value={value}>{children}</I18nContext>
}
