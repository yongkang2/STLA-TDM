import { Alert, type AlertProps } from 'antd'
import { CopyValueButton } from './CopyValueButton.tsx'

// Status icons are line icons on the shared 1.65 stroke grid, not the filled Ant Design glyphs.
const glyphs = {
  error: <><circle cx="12" cy="12" r="9" /><path d="m9 9 6 6m0-6-6 6" /></>,
  warning: <><path d="M12 4 21 20H3Z" /><path d="M12 10v4.5m0 2.5v.01" /></>,
  success: <><circle cx="12" cy="12" r="9" /><path d="m8 12.5 3 3 5-6" /></>,
  info: <><circle cx="12" cy="12" r="9" /><path d="M12 11v5.5m0-8.5v.01" /></>,
} as const

export function StatusIcon({ type }: { type: keyof typeof glyphs }) {
  return (
    <svg className="status-icon" aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.65" strokeLinecap="round" strokeLinejoin="round">
      {glyphs[type]}
    </svg>
  )
}

export function StatusAlert({ type = 'info', icon, action, title, ...rest }: AlertProps) {
  // Error text can be copied to share with an administrator (VD-103).
  const copyable = type === 'error' && typeof title === 'string' && title !== ''
  return (
    <Alert
      type={type}
      showIcon
      icon={icon ?? <StatusIcon type={type} />}
      title={title}
      action={copyable ? <>{action}<CopyValueButton value={title} what="error" /></> : action}
      {...rest}
    />
  )
}
