import { useState } from 'react'
import { PageHeader } from '../../components/PageHeader'
import { Link, useNavigate } from 'react-router'
import { AuthError } from '../../core/services/accountService'
import { usePlan, useServices, useUser } from '../../core/services/appServices'
import '../../components/chip.css'
import '../../components/sheet.css'
import '../formats.css'
import '../settings/settings.css'
import './account.css'

/** Sign in, create an account or continue as a guest; when signed in, the account and its deletion. */
export function AccountPage() {
  const user = useUser()
  return (
    <section className="container fmt account">
      <PageHeader title={user ? 'Your account' : 'Sign in'} sub={user ? (user.anonymous ? 'Guest account' : user.email) : 'Account'} tint="brass" />
      {user ? <SignedIn /> : <SignInForm />}
    </section>
  )
}

function SignInForm() {
  const { auth } = useServices()
  const navigate = useNavigate()
  const [mode, setMode] = useState<'in' | 'create'>('in')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [err, setErr] = useState('')
  const [note, setNote] = useState('')
  const [busy, setBusy] = useState(false)

  async function run(fn: () => Promise<unknown>) {
    setErr('')
    setBusy(true)
    try {
      await fn()
      navigate('/app')
    } catch (e) {
      setErr(e instanceof AuthError ? e.message : 'Something went wrong. Try again.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="panel-card account__card">
      <div className="seg" role="radiogroup" aria-label="Sign in or create an account">
        <button type="button" role="radio" aria-checked={mode === 'in'} className={mode === 'in' ? 'is-on' : ''} onClick={() => setMode('in')}>Sign in</button>
        <button type="button" role="radio" aria-checked={mode === 'create'} className={mode === 'create' ? 'is-on' : ''} onClick={() => setMode('create')}>Create account</button>
      </div>
      <form className="account__form" onSubmit={(e) => { e.preventDefault(); void run(() => (mode === 'in' ? auth.signIn(email, password) : auth.createAccount(email, password))) }}>
        <label className="field"><span>Email</span><input type="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} /></label>
        <label className="field"><span>Password</span><input type="password" autoComplete={mode === 'in' ? 'current-password' : 'new-password'} value={password} onChange={(e) => setPassword(e.target.value)} /></label>
        {err && <p className="field__err" role="alert">{err}</p>}
        <button type="submit" className="chip connect__primary" disabled={busy}>{mode === 'in' ? 'Sign in' : 'Create account'}</button>
      </form>
      <div className="settings__row">
        <button type="button" className="chip chip--sm" onClick={() => void run(() => auth.signInWithGoogle())}>Continue with Google</button>
        {auth.guests !== false && <button type="button" className="chip chip--sm" onClick={() => { auth.continueAsGuest(); navigate('/app') }}>Continue as guest</button>}
        {mode === 'in' && (
          <button type="button" className="connect__link" onClick={async () => { try { await auth.sendPasswordReset(email); setNote(auth.real ? 'If that address has an account, we sent a link to reset the password.' : `In the live app this would email a reset link to ${email}. Not in the Lab.`) } catch (e) { setErr((e as Error).message) } }}>Forgot password?</button>
        )}
      </div>
      {note && <p className="not-in-lab" role="status">{note}</p>}
      <p className="muted account__fine">Lab accounts live only in this browser: no email is sent and nothing leaves the page. Google sign-in is simulated.</p>
    </div>
  )
}

function SignedIn() {
  const { auth } = useServices()
  const user = useUser()!
  const billing = usePlan()
  const [confirm, setConfirm] = useState('')
  const [asking, setAsking] = useState(false)
  const navigate = useNavigate()
  return (
    <>
      <div className="panel-card account__card">
        <dl className="account__facts">
          <div><dt>Signed in as</dt><dd>{user.anonymous ? 'Guest' : user.displayName ?? user.email}</dd></div>
          {user.email && <div><dt>Email</dt><dd>{user.email}</dd></div>}
          <div><dt>Plan</dt><dd>{billing.planLabel()} <Link to="/app/plans" className="connect__link">See plans</Link></dd></div>
          {user.admin && <div><dt>Role</dt><dd>Admin <Link to="/app/admin" className="connect__link">Open Admin</Link></dd></div>}
        </dl>
        {user.anonymous && <p className="muted">You’re a guest. Create an account to keep your plan and come back on another device. <Link className="connect__link" to="/app/account" onClick={() => auth.signOut()}>Create an account</Link></p>}
        <div className="settings__row">
          <button type="button" className="chip chip--sm" onClick={() => { auth.signOut(); navigate('/app') }}>Sign out</button>
        </div>
      </div>
      <div className="panel-card settings__danger">
        <h2 className="panel-card__h">Delete account</h2>
        <p className="muted">Deletes your account, your plan and every deck and game synced into this browser. This can’t be undone.</p>
        {!asking ? (
          <button type="button" className="chip chip--sm" onClick={() => setAsking(true)}>Delete my account…</button>
        ) : (
          <div className="account__form">
            <label className="field"><span>Type DELETE to confirm</span><input value={confirm} onChange={(e) => setConfirm(e.target.value)} /></label>
            <div className="settings__row">
              <button type="button" className="chip chip--sm settings__yes" disabled={confirm !== 'DELETE'} onClick={async () => { await auth.deleteAccount(); navigate('/app') }}>Delete account</button>
              <button type="button" className="chip chip--sm" onClick={() => { setAsking(false); setConfirm('') }}>Keep it</button>
            </div>
          </div>
        )}
      </div>
    </>
  )
}
