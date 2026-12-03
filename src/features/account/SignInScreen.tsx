import { cloneElement, useEffect, useState, type FormEvent, type ReactElement } from 'react'
import { AuthError } from '../../core/services/accountService'
import { useServices } from '../../core/services/appServices'
import '../../components/chip.css'
import '../../components/sheet.css'
import '../sync/sync.css'
import './account.css'

type Mode = 'signIn' | 'create' | 'reset'

const TITLE: Record<Mode, string> = { signIn: 'Sign in', create: 'Create your account', reset: 'Reset your password' }
const ACTION: Record<Mode, string> = { signIn: 'Sign in', create: 'Create account', reset: 'Send reset link' }
/** Live auth_service.dart: said after a wrong email or password, for accounts made with Google. */
const GOOGLE_ONLY_HINT = 'If you signed up with Google, use Continue with Google, or tap Forgot password to create a password.'
const WRONG_CREDENTIAL = new Set(['wrong-password', 'invalid-credential', 'user-not-found', 'invalid-login-credentials'])
const EMAIL_RE = /^[^@\s]+@[^@\s]+\.[^@\s]+$/

/**
 * The sign-in screen in front of the app when the backend is on, as the live
 * app's login_page.dart has it: sign in, create an account (password twice),
 * reset a password, Continue with Google, and the Terms and Privacy links. A
 * new account's verification email is sent quietly; live shows no notice for
 * it here either.
 */
export function SignInScreen() {
  const { auth, session } = useServices()
  const [mode, setMode] = useState<Mode>('signIn')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [confirm, setConfirm] = useState('')
  const [checks, setChecks] = useState<Partial<Record<'email' | 'password' | 'confirm', string>>>({})
  const [error, setError] = useState<string | null>(null)
  const [info, setInfo] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  // Why this browser was signed out (a day idle, an admin), or a failed return from Google: said once.
  useEffect(() => {
    const redirect = auth.takeRedirectError?.() ?? null
    // Disabled by an admin's block: the blocked page, as after a window sign-in.
    if (redirect?.code === 'user-disabled' && session) session.suspendDisabled()
    // oxlint-disable-next-line react/set-state-in-effect -- a one-time message taken from the services (taken in render it would be lost to StrictMode's second render)
    else if (redirect) setError(redirect.message)
    const why = session?.takeMessage() ?? null
    if (why) setInfo(why)
  }, [auth, session])

  const switchTo = (m: Mode) => {
    setMode(m)
    setError(null)
    setInfo(null)
    setChecks({})
  }

  async function run(work: () => Promise<unknown>) {
    // Signing in is activity: a player back after days is not signed straight out again.
    session?.touched()
    setBusy(true)
    setError(null)
    setInfo(null)
    try {
      await work()
    } catch (e) {
      if (e instanceof AuthError && e.code === 'redirecting') setInfo(e.message)
      // Disabled by an admin's block: the blocked page, not a sign-in error.
      else if (e instanceof AuthError && e.code === 'user-disabled' && session) session.suspendDisabled()
      else if (e instanceof AuthError) setError(mode === 'signIn' && e.code && WRONG_CREDENTIAL.has(e.code) ? `${e.message} ${GOOGLE_ONLY_HINT}` : e.message)
      else setError(`Something went wrong: ${(e as Error).message}`)
    } finally {
      setBusy(false)
    }
  }

  function validate(): boolean {
    const c: typeof checks = {}
    const e = email.trim()
    if (!e) c.email = 'Enter your email'
    else if (!EMAIL_RE.test(e)) c.email = 'That email address looks wrong'
    if (mode !== 'reset') {
      if (!password) c.password = 'Enter your password'
      else if (mode === 'create' && password.length < 8) c.password = 'Use at least 8 characters'
    }
    if (mode === 'create' && confirm !== password) c.confirm = 'Passwords don’t match'
    setChecks(c)
    return Object.keys(c).length === 0
  }

  function submit(ev: FormEvent) {
    ev.preventDefault()
    if (!validate()) return
    const e = email.trim()
    if (mode === 'signIn') void run(() => auth.signIn(e, password))
    else if (mode === 'create') void run(() => auth.createAccount(e, password))
    else void run(async () => {
      await auth.sendPasswordReset(e)
      setMode('signIn')
      setInfo(`Check ${e} for a link to reset your password.`)
    })
  }

  return (
    <main className="signin" aria-labelledby="signin-title">
      <div className="panel-card signin__card">
        <p className="signin__brand">Arena Coach</p>
        <p className="muted signin__tag">Your decks, win rates and an AI coach, on every device.</p>
        <h1 id="signin-title" className="signin__title">{TITLE[mode]}</h1>
        <form className="account__form" onSubmit={submit} noValidate>
          <Field label="Email" id="signin-email" error={checks.email}>
            <input id="signin-email" type="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} />
          </Field>
          {mode !== 'reset' && (
            <Field label="Password" id="signin-password" error={checks.password}>
              <input id="signin-password" type="password" autoComplete={mode === 'create' ? 'new-password' : 'current-password'} value={password} onChange={(e) => setPassword(e.target.value)} />
            </Field>
          )}
          {mode === 'create' && (
            <Field label="Confirm password" id="signin-confirm" error={checks.confirm}>
              <input id="signin-confirm" type="password" autoComplete="new-password" value={confirm} onChange={(e) => setConfirm(e.target.value)} />
            </Field>
          )}
          {mode === 'signIn' && (
            <button type="button" className="connect__link signin__forgot" disabled={busy} onClick={() => switchTo('reset')}>Forgot password?</button>
          )}
          {error && <p className="field__err" role="alert">{error}</p>}
          {info && <p className="signin__info" role="status">{info}</p>}
          <button type="submit" className="chip connect__primary" disabled={busy}>{busy ? 'Working…' : ACTION[mode]}</button>
        </form>
        {mode !== 'reset' && (
          <>
            <p className="signin__or muted" aria-hidden="true">or</p>
            <button type="button" className="chip signin__google" disabled={busy} onClick={() => void run(() => auth.signInWithGoogle())}>Continue with Google</button>
          </>
        )}
        <div className="signin__switch">
          {mode === 'signIn' && <button type="button" className="connect__link" onClick={() => switchTo('create')}>New here? Create an account</button>}
          {mode !== 'signIn' && <button type="button" className="connect__link" onClick={() => switchTo('signIn')}>Already have an account? Sign in</button>}
        </div>
        <p className="muted signin__fine">
          By continuing you agree to the <a href="terms.html" target="_blank" rel="noopener">Terms</a> and <a href="privacy.html" target="_blank" rel="noopener">Privacy Policy</a>.
        </p>
      </div>
    </main>
  )
}

/** A labelled input with its check message under it (outside the label, tied to the input). */
function Field({ label, id, error, children }: { label: string; id: string; error?: string; children: ReactElement<{ 'aria-invalid'?: boolean; 'aria-describedby'?: string }> }) {
  return (
    <div className="field">
      <label htmlFor={id}>{label}</label>
      {cloneElement(children, { 'aria-invalid': error ? true : undefined, 'aria-describedby': error ? `${id}-err` : undefined })}
      {error && <small className="field__err" id={`${id}-err`}>{error}</small>}
    </div>
  )
}
