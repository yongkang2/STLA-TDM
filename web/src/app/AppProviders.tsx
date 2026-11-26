import { ConfigProvider } from 'antd'
import enUS from 'antd/locale/en_US'
import zhCN from 'antd/locale/zh_CN'
import type { ReactNode } from 'react'
import { BrowserRouter } from 'react-router'
import { I18nProvider } from '../i18n/I18nProvider.tsx'
import { useI18n } from '../i18n/useI18n.ts'
import { antdTheme } from './theme.ts'

function ThemedConfig({ children }: { children: ReactNode }) {
  const { locale } = useI18n()
  return (
    <ConfigProvider locale={locale === 'zh-CN' ? zhCN : enUS} theme={antdTheme}>
      {children}
    </ConfigProvider>
  )
}

export function AppProviders({ children }: { children: ReactNode }) {
  return (
    <I18nProvider>
      <ThemedConfig>
        <BrowserRouter>{children}</BrowserRouter>
      </ThemedConfig>
    </I18nProvider>
  )
}
