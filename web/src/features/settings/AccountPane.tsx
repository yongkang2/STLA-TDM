import { useState } from 'react'
import { Action } from '../../app/Action.tsx'
import { MenuIcon } from '../../app/ContextMenu.tsx'
import { errorMessageKey } from '../../api/errorMessages.ts'
import { useI18n } from '../../i18n/useI18n.ts'
import type { MessageKey } from '../../i18n/messages.ts'
import { useAuth } from '../account/useAuth.ts'

export function AccountPane() {
  const { state, signOut } = useAuth()
  const { t } = useI18n()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<MessageKey>()
  if (state.status !== 'authenticated') return null

  async function leave() {
    setBusy(true)
    setError(undefined)
    try {
      await signOut()
    } catch (err) {
      setError(errorMessageKey(err))
      setBusy(false)
    }
  }

  return (
    <>
      <div className="account-summary">
        <span className="account-avatar" aria-hidden="true">{Array.from(state.account.displayName)[0]}</span>
        <div><strong>{state.account.displayName}</strong><p className="setting-help">{state.account.username}</p></div>
        <Action intent="secondary" loading={busy} onClick={() => void leave()}><MenuIcon action="logout" />{t('auth.signOut')}</Action>
      </div>
      {error && <p role="alert" className="team-error">{t(error)}</p>}
    </>
  )
}
