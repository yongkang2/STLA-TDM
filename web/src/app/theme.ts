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
