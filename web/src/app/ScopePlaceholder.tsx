import { Empty } from 'antd'
import { useEffect, useRef } from 'react'
import { useI18n } from '../i18n/useI18n.ts'
import type { MessageKey } from '../i18n/messages.ts'

export function ScopePlaceholder({ titleKey }: { titleKey: MessageKey }) {
  const { t } = useI18n()
  const heading = useRef<HTMLHeadingElement>(null)
  const firstRender = useRef(true)

  // Move focus to the heading after navigation, but not on first load.
  useEffect(() => {
    if (firstRender.current) {
      firstRender.current = false
      return
    }
    heading.current?.focus()
  }, [titleKey])

  return (
    <section>
      <h1 ref={heading} tabIndex={-1}>
        {t(titleKey)}
      </h1>
      <Empty description={t('scope.empty')} />
    </section>
  )
}
