import { ConfigProvider } from 'antd'
import enUS from 'antd/locale/en_US'
import zhCN from 'antd/locale/zh_CN'
import { useLayoutEffect, type ReactNode } from 'react'
import { BrowserRouter } from 'react-router'
import { I18nProvider } from '../i18n/I18nProvider.tsx'
import { useI18n } from '../i18n/useI18n.ts'
import { useResolvedAppearance } from './preferences.ts'
import { darkAntdTheme, lightAntdTheme } from './theme.ts'
import { ToastProvider } from './ToastProvider.tsx'
import { TruncationTips } from './TruncationTips.tsx'

function ThemedConfig({ children }: { children: ReactNode }) {
  const { locale } = useI18n()
  const resolved = useResolvedAppearance()
  useLayoutEffect(() => {
    document.documentElement.dataset.theme = resolved
  }, [resolved])
  return (
    <ConfigProvider wave={{ disabled: true }} button={{ autoInsertSpace: false }} locale={locale === 'zh-CN' ? zhCN : enUS} theme={resolved === 'dark' ? darkAntdTheme : lightAntdTheme}>
      {children}
    </ConfigProvider>
  )
}

export function AppProviders({ children }: { children: ReactNode }) {
  return (
    <I18nProvider>
      <ThemedConfig>
        <ToastProvider>
          <BrowserRouter>{children}</BrowserRouter>
          <TruncationTips />
        </ToastProvider>
      </ThemedConfig>
    </I18nProvider>
  )
}
