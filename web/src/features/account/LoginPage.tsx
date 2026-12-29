import { Checkbox, Glass } from 'glisse'
import { Action } from '../../app/Action.tsx'
import { useLayoutEffect, useRef, useState, type CSSProperties, type FormEvent, type MouseEvent } from 'react'
import { Navigate, useLocation } from 'react-router'
import { ApiError } from '../../api/client.ts'
import { errorMessageKey } from '../../api/errorMessages.ts'
import { register } from '../../api/session.ts'
import wordmark from '../../assets/stellantis-wordmark-light.png'
import { BrandScene } from '../../app/BrandScene.tsx'
import { FormSummary } from '../../app/FormSummary.tsx'
import { reducedMotion, shake } from '../../app/motion.ts'
import { useResolvedAppearance } from '../../app/preferences.ts'
import { StatusIcon } from '../../app/StatusAlert.tsx'
import { useGlass } from '../../app/useGlass.ts'
import { LanguageToggle } from '../../i18n/LanguageToggle.tsx'
import type { MessageKey } from '../../i18n/messages.ts'
import { useI18n } from '../../i18n/useI18n.ts'
import { AuthField } from './AuthField.tsx'
import { StatusScreen } from './StatusScreen.tsx'
import { useAuth } from './useAuth.ts'

type Mode = 'signIn' | 'register'
type FieldName = 'username' | 'displayName' | 'password'
type FieldErrors = Partial<Record<FieldName, MessageKey>>
const fieldLabels: Record<FieldName, MessageKey> = { username: 'auth.username', displayName: 'auth.displayName', password: 'auth.password' }
type Notice = { kind: 'info' | 'error'; key: MessageKey }

const minPasswordLength = 8

export function LoginPage() {
  const { t } = useI18n()
  const { state, signIn, retry } = useAuth()
  const glass = useGlass()
  const theme = useResolvedAppearance()
  const location = useLocation()
  const [mode, setMode] = useState<Mode>('signIn')
  const [replayKey, setReplayKey] = useState(0)
  const [username, setUsername] = useState('')
  const [displayName, setDisplayName] = useState('')
  const [password, setPassword] = useState('')
  const [remember, setRemember] = useState(false)
  const [errors, setErrors] = useState<FieldErrors>({})
  const [summary, setSummary] = useState<FieldName[]>([])
  const [notice, setNotice] = useState<Notice>()
  const [busy, setBusy] = useState(false)
  const heading = useRef<HTMLHeadingElement>(null)
  const authed = state.status === 'authenticated'
  const [submitted, setSubmitted] = useState(false)
  const panel = useRef<HTMLDivElement>(null)
  const previousHeight = useRef(0)
  const changeMode = (next: Mode) => {
    previousHeight.current = panel.current?.getBoundingClientRect().height ?? 0
    setMode(next)
  }
  useLayoutEffect(() => {
    const el = panel.current
    const height = previousHeight.current
    if (!el || !height || !el.animate || reducedMotion()) return
    previousHeight.current = 0
    const animation = el.animate([{ height: height + 'px' }, { height: el.offsetHeight + 'px' }],
      { duration: 190, easing: 'cubic-bezier(.2,.75,.25,1)' })
    return () => animation.cancel()
  }, [mode])
  const fields = useRef<Record<FieldName, HTMLInputElement | null>>({ username: null, displayName: null, password: null })

  useLayoutEffect(() => {
    if (notice?.key === 'auth.registered') fields.current.password?.focus()
  }, [notice])

  if (state.status === 'loading' || state.status === 'error') {
    return <StatusScreen state={state} retry={retry} />
  }
  const from = (location.state as { from?: string } | null)?.from
  const destination = authed && <Navigate to={from ?? '/overview'} replace />
  if (authed && !submitted) return <>{destination}<StatusScreen state={{ status: 'loading' }} retry={retry} stage="preparing" /></>

  const registering = mode === 'register'

  const switchMode = () => {
    changeMode(registering ? 'signIn' : 'register')
    setErrors({})
    setSummary([])
    setNotice(undefined)
    setPassword('')
    requestAnimationFrame(() => heading.current?.focus())
  }

  const fail = (found: FieldErrors, message?: Notice) => {
    setErrors(found)
    setNotice(message)
    const first = (['username', 'displayName', 'password'] as const).find((name) => found[name])
    if (first) fields.current[first]?.focus()
    for (const name of ['username', 'displayName', 'password'] as const) {
      if (found[name]) shake(fields.current[name]?.closest('.login-field-control') ?? null)
    }
  }

  const check = (name: FieldName, value: string): MessageKey | undefined => {
    if (name === 'username') return value.trim() ? undefined : 'auth.usernameRequired'
    if (name === 'displayName') return value.trim() ? undefined : 'error.display-name-invalid'
    if (!value) return 'auth.passwordRequired'
    return registering && value.length < minPasswordLength ? 'error.password-too-short' : undefined
  }
  const validate = (): FieldErrors => {
    const found: FieldErrors = {}
    const values = { username, displayName, password }
    for (const name of registering ? (['username', 'displayName', 'password'] as const) : (['username', 'password'] as const)) {
      const key = check(name, values[name])
      if (key) found[name] = key
    }
    return found
  }
  // A field is checked when the user leaves it; once it shows an error, typing re-checks it and clears it as soon as it is valid.
  const setField = (name: FieldName, value: string, set: (value: string) => void) => {
    set(value)
    if (errors[name]) setErrors((previous) => ({ ...previous, [name]: check(name, value) }))
  }
  const leaveField = (name: FieldName, value: string) => setErrors((previous) => ({ ...previous, [name]: check(name, value) }))

  const submit = async (event: FormEvent) => {
    event.preventDefault()
    if (busy) return
    const found = validate()
    if (Object.keys(found).length > 0) {
      setSummary(Object.keys(found) as FieldName[])
      return fail(found)
    }

    setBusy(true)
    setErrors({})
    setSummary([])
    setNotice(undefined)
    try {
      if (registering) {
        await register(username.trim(), displayName.trim(), password)
        changeMode('signIn')
        setPassword('')
        setNotice({ kind: 'info', key: 'auth.registered' })
      } else {
        setSubmitted(true)
        await signIn(username.trim(), password, remember)
      }
    } catch (error) {
      setSubmitted(false)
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
    const target = event.target as HTMLElement
    if (!target.closest('.auth-content, .auth-language')) setReplayKey((n) => n + 1)
  }

  const bind = (name: FieldName) => (element: HTMLInputElement | null) => {
    fields.current[name] = element
  }
  const message = (name: FieldName) => (errors[name] ? t(errors[name]) : undefined)

  const cardContent = (
    <>
      <span className="brand-mark login-brand" role="img" aria-label={t('brand.stellantis')}>
        <span className="brand-glyph" style={{ '--wordmark': `url(${wordmark})` } as CSSProperties} />
      </span>
      <h1 ref={heading} tabIndex={-1} id="auth-title">
        {registering ? t('auth.register') : t('auth.signIn')}
      </h1>
      {notice?.kind === 'info' && <p className="auth-notice" role="status"><StatusIcon type="success" />{t(notice.key)}</p>}
      <form className="auth-form" noValidate aria-labelledby="auth-title" aria-busy={busy} onSubmit={submit}>
        <FormSummary labels={summary.filter((name) => errors[name]).map((name) => t(fieldLabels[name]))} />
        <AuthField
          id="username"
          label={t('auth.username')}
          icon="user"
          autoComplete="username"
          value={username}
          onChange={(value) => setField('username', value, setUsername)}
          onBlur={() => leaveField('username', username)}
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
            onChange={(value) => setField('displayName', value, setDisplayName)}
            onBlur={() => leaveField('displayName', displayName)}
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
          onChange={(value) => setField('password', value, setPassword)}
          onBlur={() => leaveField('password', password)}
          error={message('password')}
          inputRef={bind('password')}
        />
        {!registering && (
          <label className="auth-remember">
            <Checkbox checked={remember} onCheckedChange={setRemember} data-theme={theme} />
            {t('auth.remember')}
          </label>
        )}
        {notice?.kind === 'error' && <p className="auth-notice auth-notice-error" role="alert"><StatusIcon type="error" />{t(notice.key)}</p>}
        <Action intent="primary" size="large" className="auth-submit submit-button" type="submit" aria-disabled={busy || undefined} data-phase={authed ? 'done' : busy ? 'busy' : 'idle'}>
          <span className="submit-label" data-for="idle" aria-hidden={busy || authed}>{registering ? t('auth.register') : t('auth.signIn')}</span>
          <span className="submit-label" data-for="busy" aria-hidden={!busy || authed}>{t('auth.signingIn')}</span>
          <span className="submit-label" data-for="done" aria-hidden={!authed}>{t('auth.signedIn')}</span>
        </Action>
      </form>
      <p className="auth-footer">
        <span>{registering ? t('auth.haveAccount') : t('auth.noAccount')}</span>{' '}
        <Action intent="inline" onClick={switchMode} disabled={busy}>
          {registering ? t('auth.signIn') : t('auth.register')}
        </Action>
      </p>
    </>
  )

  return (
    <main className="auth-shell" inert={authed} onClick={replay}>
      <div className="auth-backdrop" data-glisse-backdrop="" aria-hidden="true">
        <BrandScene animate replayKey={replayKey} className="auth-scene" />
      </div>
      <div className="auth-language">
        <LanguageToggle />
      </div>
      {glass ? (
        <Glass ref={panel} variant="regular" data-theme={theme} className="auth-content">
          {cardContent}
        </Glass>
      ) : (
        <div ref={panel} className="auth-content glass-surface">
          {cardContent}
        </div>
      )}
      {destination}
    </main>
  )
}
