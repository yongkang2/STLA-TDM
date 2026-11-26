import { Button, Spin } from 'antd'
import { errorMessageKey } from '../../api/errorMessages.ts'
import { useI18n } from '../../i18n/useI18n.ts'

export type LoadingOrError = { status: 'loading' } | { status: 'error'; error: unknown }

// Shown while the session or workspace is loading, or when the local service cannot be reached.
export function StatusScreen({ state, retry }: { state: LoadingOrError; retry: () => void }) {
  const { t } = useI18n()

  if (state.status === 'loading') {
    return (
      <div className="screen-center">
        <Spin aria-label={t('common.loading')} />
      </div>
    )
  }
  return (
    <div className="screen-center" role="alert">
      <p>{t(errorMessageKey(state.error))}</p>
      <Button onClick={retry}>{t('common.retry')}</Button>
    </div>
  )
}
