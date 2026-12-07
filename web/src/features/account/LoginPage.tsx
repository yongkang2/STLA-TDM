import { useLayoutEffect, useRef, useState, type CSSProperties, type FormEvent, type MouseEvent } from 'react'
import { Navigate, useLocation } from 'react-router'
import { ApiError } from '../../api/client.ts'
import { errorMessageKey } from '../../api/errorMessages.ts'
import { register } from '../../api/session.ts'
import wordmark from '../../assets/stellantis-wordmark-light.png'
import { BrandScene } from '../../app/BrandScene.tsx'
import { LanguageToggle } from '../../i18n/LanguageToggle.tsx'
import type { MessageKey } from '../../i18n/messages.ts'
import { useI18n } from '../../i18n/useI18n.ts'
import { AuthField } from './AuthField.tsx'
import { StatusScreen } from './StatusScreen.tsx'
import { useAuth } from './useAuth.ts'

type Mode = 'signIn' | 'register'
type FieldName = 'username' | 'displayName' | 'password'
type FieldErrors = Partial<Record<FieldName, MessageKey>>
type Notice = { kind: 'info' | 'error'; key: MessageKey }

const minPasswordLength = 8

export function LoginPage() {
  const { t } = useI18n()
  const { state, signIn, retry } = useAuth()
  const location = useLocation()
  const [mode, setMode] = useState<Mode>('signIn')
  const [replayKey, setReplayKey] = useState(0)
  const [username, setUsername] = useState('')
  const [displayName, setDisplayName] = useState('')
  const [password, setPassword] = useState('')
  const [remember, setRemember] = useState(false)
  const [errors, setErrors] = useState<FieldErrors>({})
  const [notice, setNotice] = useState<Notice>()
  const [busy, setBusy] = useState(false)
  const heading = useRef<HTMLHeadingElement>(null)
  const fields = useRef<Record<FieldName, HTMLInputElement | null>>({ username: null, displayName: null, password: null })

  useLayoutEffect(() => {
    if (notice?.key === 'auth.registered') fields.current.password?.focus()
  }, [notice])

  if (state.status === 'loading' || state.status === 'error') {
    return <StatusScreen state={state} retry={retry} />
  }
  if (state.status === 'authenticated') {
    const from = (location.state as { from?: string } | null)?.from
    return <Navigate to={from ?? '/overview'} replace />
  }

  const registering = mode === 'register'

  const switchMode = () => {
    setMode(registering ? 'signIn' : 'register')
    setErrors({})
    setNotice(undefined)
    setPassword('')
    requestAnimationFrame(() => heading.current?.focus())
  }

  const fail = (found: FieldErrors, message?: Notice) => {
    setErrors(found)
    setNotice(message)
    const first = (['username', 'displayName', 'password'] as const).find((name) => found[name])
    if (first) fields.current[first]?.focus()
  }

  const validate = (): FieldErrors => {
    const found: FieldErrors = {}
    if (!username.trim()) found.username = 'auth.usernameRequired'
    if (registering && !displayName.trim()) found.displayName = 'error.display-name-invalid'
    if (!password) found.password = 'auth.passwordRequired'
    else if (registering && password.length < minPasswordLength) found.password = 'error.password-too-short'
    return found
  }

  const submit = async (event: FormEvent) => {
    event.preventDefault()
    if (busy) return
    const found = validate()
    if (Object.keys(found).length > 0) return fail(found)

    setBusy(true)
    setErrors({})
    setNotice(undefined)
    try {
      if (registering) {
        await register(username.trim(), displayName.trim(), password)
        setMode('signIn')
        setPassword('')
        setNotice({ kind: 'info', key: 'auth.registered' })
      } else {
        await signIn(username.trim(), password, remember)
      }
    } catch (error) {
      const registrationUnconfirmed = registering && (
        !(error instanceof ApiError) || error.code === 'unavailable' || error.status >= 500
      )
      const key = registrationUnconfirmed
        ? 'auth.registrationInterrupted'
        : errorMessageKey(error)
      const field = error instanceof ApiError ? error.field : undefined
      if (field === 'username' || field === 'displayName' || field === 'password') fail({ [field]: key })
      else setNotice({ kind: 'error', key })
    } finally {
      setBusy(false)
    }
  }

  const replay = (event: MouseEvent) => {
    if (!(event.target as HTMLElement).closest('.auth-content')) setReplayKey((n) => n + 1)
  }

  const bind = (name: FieldName) => (element: HTMLInputElement | null) => {
    fields.current[name] = element
  }
  const message = (name: FieldName) => (errors[name] ? t(errors[name]) : undefined)

  return (
    <main className="auth-shell" onClick={replay}>
      <BrandScene animate replayKey={replayKey} className="auth-scene" />
      <div className="auth-content glass-surface">
        <div className="auth-language">
          <LanguageToggle glass />
        </div>
        <span className="brand-mark login-brand" role="img" aria-label={t('brand.stellantis')}>
          <span className="brand-glyph" style={{ '--wordmark': `url(${wordmark})` } as CSSProperties} />
        </span>
        <h1 ref={heading} tabIndex={-1} id="auth-title">
          {registering ? t('auth.register') : t('auth.signIn')}
        </h1>
        {notice?.kind === 'info' && <p className="auth-notice" role="status">{t(notice.key)}</p>}
        <form className="auth-form" noValidate aria-labelledby="auth-title" aria-busy={busy} onSubmit={submit}>
          <AuthField
            id="username"
            label={t('auth.username')}
            icon="user"
            autoComplete="username"
            value={username}
            onChange={setUsername}
            error={message('username')}
            inputRef={bind('username')}
          />
          {registering && (
            <AuthField
              id="displayName"
              label={t('auth.displayName')}
              icon="user"
              autoComplete="name"
              value={displayName}
              onChange={setDisplayName}
              error={message('displayName')}
              inputRef={bind('displayName')}
            />
          )}
          <AuthField
            key={mode}
            id="password"
            label={t('auth.password')}
            icon="lock"
            password
            autoComplete={registering ? 'new-password' : 'current-password'}
            value={password}
            onChange={setPassword}
            error={message('password')}
            inputRef={bind('password')}
          />
          {!registering && (
            <label className="auth-remember">
              <input type="checkbox" checked={remember} onChange={(event) => setRemember(event.target.checked)} />
              {t('auth.remember')}
            </label>
          )}
          {notice?.kind === 'error' && <p className="auth-notice auth-notice-error" role="alert">{t(notice.key)}</p>}
          <button className="glass-button glass-button-primary auth-submit" type="submit" disabled={busy}>
            {registering ? t('auth.register') : t('auth.signIn')}
          </button>
        </form>
        <p className="auth-footer">
          <span>{registering ? t('auth.haveAccount') : t('auth.noAccount')}</span>{' '}
          <button type="button" className="glass-button" onClick={switchMode} disabled={busy}>
            {registering ? t('auth.signIn') : t('auth.register')}
          </button>
        </p>
      </div>
    </main>
  )
}
