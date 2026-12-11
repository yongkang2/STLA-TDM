import { useEffect, useState } from 'react'
import { useI18n } from '../i18n/useI18n.ts'

export const skeletonDelayMs = 300

// Loading shows nothing for the first 300 ms, then three bars shaped like the content that is coming (VD-062).
export function LoadingSkeleton() {
  const { t } = useI18n()
  const [shown, setShown] = useState(false)
  useEffect(() => {
    const timer = window.setTimeout(() => setShown(true), skeletonDelayMs)
    return () => window.clearTimeout(timer)
  }, [])
  return (
    <div className="loading-skeleton" role="status" aria-label={t('common.loading')} aria-busy="true">
      {shown && <div className="skeleton-bars" aria-hidden="true"><span /><span /><span /></div>}
    </div>
  )
}
