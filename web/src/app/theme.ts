import { theme, type ThemeConfig } from 'antd'

// Values mirror the docs/DESIGN.md YAML; keep the two in sync.
export const tokens = {
  primary: '#3860C7',
  primaryHover: '#2F52AD',
  primaryPressed: '#26438F',
  background: '#0A1334',
  link: '#B4C8FF',
  text: '#F2F5FC',
  textSecondary: '#B9C3DC',
  divider: 'rgba(255,255,255,0.14)',
  controlBorder: 'rgba(255,255,255,0.45)',
  surface: 'rgba(255,255,255,0.07)',
  focus: '#A9C1FF',
  success: '#7FDCAA',
  warning: '#F0C36B',
  danger: '#FF9EA6',
  fontFamily: '"Encode Sans", "Microsoft YaHei UI", "Microsoft YaHei", "Segoe UI", sans-serif',
} as const

export const antdTheme: ThemeConfig = {
  algorithm: theme.darkAlgorithm,
  token: {
    colorPrimary: tokens.primary,
    colorPrimaryHover: tokens.primaryHover,
    colorPrimaryActive: tokens.primaryPressed,
    colorLink: tokens.link,
    colorSuccess: tokens.success,
    colorWarning: tokens.warning,
    colorError: tokens.danger,
    colorText: tokens.text,
    colorTextSecondary: tokens.textSecondary,
    colorBgBase: tokens.background,
    colorBgContainer: tokens.surface,
    colorBorder: tokens.controlBorder,
    colorBorderSecondary: tokens.divider,
    fontFamily: tokens.fontFamily,
    fontSize: 14,
    controlHeight: 36,
    borderRadius: 4,
    borderRadiusLG: 8,
  },
}

// The calendar-first shell uses light content surfaces; sign-in keeps the dark glass theme above.
export const lightTokens = {
  primary: '#243882',
  primaryHover: '#1d2d6b',
  primaryPressed: '#16235a',
  background: '#f4f5f8',
  text: '#202530',
  textSecondary: '#5a6374',
  divider: '#e1e5ee',
  controlBorder: '#8892a6',
  surface: '#ffffff',
  success: '#1f7a4d',
  warning: '#8a5a00',
  danger: '#b3261e',
} as const

export const lightAntdTheme: ThemeConfig = {
  inherit: false,
  algorithm: theme.defaultAlgorithm,
  token: {
    colorPrimary: lightTokens.primary,
    colorPrimaryHover: lightTokens.primaryHover,
    colorPrimaryActive: lightTokens.primaryPressed,
    colorLink: lightTokens.primary,
    colorSuccess: lightTokens.success,
    colorWarning: lightTokens.warning,
    colorError: lightTokens.danger,
    colorText: lightTokens.text,
    colorTextSecondary: lightTokens.textSecondary,
    colorBgBase: '#ffffff',
    colorBgContainer: lightTokens.surface,
    colorBorder: lightTokens.controlBorder,
    colorBorderSecondary: lightTokens.divider,
    fontFamily: tokens.fontFamily,
    fontSize: 14,
    controlHeight: 36,
    borderRadius: 4,
    borderRadiusLG: 8,
  },
}