import type { CSSProperties, ReactNode } from 'react'
import wordmark from '../../assets/stellantis-wordmark-light.png'
import { useI18n } from '../../i18n/useI18n.ts'

export function EntryPanel({ title, children }: { title: string; children: ReactNode }) {
  const { t } = useI18n()

  return (
    <section className="team-entry glass-surface" aria-labelledby="team-entry-title">
      <div className="team-entry-brand">
        <span className="brand-mark" role="img" aria-label={t('brand.stellantis')}>
          <span className="brand-glyph" style={{ '--wordmark': `url(${wordmark})` } as CSSProperties} />
        </span>
        <span className="team-entry-identity"><b>{t('shared.workspaceName')}</b><small>STLA-TDM</small></span>
      </div>
      <div className="team-entry-form">
        <h1 id="team-entry-title" tabIndex={-1}>{title}</h1>
        {children}
      </div>
    </section>
  )
}
