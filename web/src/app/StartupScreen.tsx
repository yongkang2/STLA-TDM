import { useState, type CSSProperties } from 'react'
import wordmark from '../assets/stellantis-wordmark-light.png'
import { useI18n } from '../i18n/useI18n.ts'

export type StartupStage = 'connecting' | 'reading' | 'preparing'
const stages: StartupStage[] = ['connecting', 'reading', 'preparing']

// Startup wait screen: the wordmark and one status line that follows the real stage (VD-070).
// The line is plain static text, so reduced motion needs no special case.
export function StartupScreen({ stage = 'reading' }: { stage?: StartupStage }) {
  const { t } = useI18n()
  const current = stages.indexOf(stage)
  const [reached, setReached] = useState(current)
  if (current > reached) setReached(current)
  return (
    <div className="screen-center startup-screen">
      <span className="brand-glyph" style={{ '--wordmark': `url(${wordmark})` } as CSSProperties} />
      <p role="status"><span key={reached}>{t(`startup.${stages[reached]}`)}</span></p>
    </div>
  )
}