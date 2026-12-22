import { useEffect, useState } from 'react'
import { useI18n } from '../i18n/useI18n.ts'

export const skeletonDelayMs = 300

export type SkeletonVariant = 'default' | 'table' | 'cards'

// Loading shows nothing for the first 300 ms, then bars shaped like the content that is coming (VD-062).
export function LoadingSkeleton({ variant = 'default' }: { variant?: SkeletonVariant } = {}) {
  const { t } = useI18n()
  const [shown, setShown] = useState(false)
  useEffect(() => {
    const timer = window.setTimeout(() => setShown(true), skeletonDelayMs)
    return () => window.clearTimeout(timer)
  }, [])
  const count = variant === 'table' ? 5 : variant === 'cards' ? 4 : 3
  return (
    <div className="loading-skeleton" data-variant={variant} role="status" aria-label={t('common.loading')} aria-busy="true">
      {shown && (
        <div className="skeleton-bars" aria-hidden="true">
          {Array.from({ length: count }, (_, i) => <span key={i} />)}
        </div>
      )}
    </div>
  )
}
