import { Action } from '../../app/Action.tsx'
import { StartupScreen, type StartupStage } from '../../app/StartupScreen.tsx'
import { errorMessageKey } from '../../api/errorMessages.ts'
import { useI18n } from '../../i18n/useI18n.ts'

export type LoadingOrError = { status: 'loading' } | { status: 'error'; error: unknown }

// Shown while the session or workspace is loading, or when the local service cannot be reached.
export function StatusScreen({ state, retry, stage }: { state: LoadingOrError; retry: () => void; stage?: StartupStage }) {
  const { t } = useI18n()

  if (state.status === 'loading') {
    return <StartupScreen stage={stage} />
  }
  return (
    <div className="screen-center" role="alert">
      <p>{t(errorMessageKey(state.error))}</p>
      <Action intent="utility" onClick={retry}>{t('common.retry')}</Action>
    </div>
  )
}
