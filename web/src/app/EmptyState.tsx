import type { ReactNode } from 'react'

type EmptyIcon = 'search' | 'folder' | 'table'

export function EmptyState({
  title,
  description,
  action,
  className = '',
}: {
  icon?: EmptyIcon
  title: ReactNode
  description?: ReactNode
  action?: ReactNode
  className?: string
}) {
  return (
    <div className={`empty-state ${className}`.trim()}>
      <p className="empty-state-title" role="status">{title}</p>
      {description && <p className="empty-state-description">{description}</p>}
      {action && <div className="empty-state-action">{action}</div>}
    </div>
  )
}
