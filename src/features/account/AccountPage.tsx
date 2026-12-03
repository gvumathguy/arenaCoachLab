import { useState } from 'react'
import { PageHeader } from '../../components/PageHeader'
import { Link, useNavigate } from 'react-router'
import { AuthError } from '../../core/services/accountService'
import { useDataSource, useDecks, useMatches, usePlan, useServices, useUser } from '../../core/services/appServices'
import { visibleDecks } from '../../core/stats'
import { SyncArt } from '../../components/HeaderArt'
import '../../components/chip.css'
import '../../components/sheet.css'
import '../formats.css'
import '../settings/settings.css'
import './account.css'

/** Sign in, create an account or continue as a guest; when signed in, the account and its deletion. */
export function AccountPage() {
  const user = useUser()
  if (user) {
    return (
      <section className="container fmt account">
        <PageHeader title="Your account" sub={user.anonymous ? 'Guest account' : user.email} tint="brass" />
        <SignedIn />
      </section>
    )
  }
  return (
    <section className="container fmt account">
      <PageHeader title="Sign in" lede="Keep your games, ladders and profile with you on any browser." tint="brass" art={<SyncArt />} />
      <div className="signin-grid">
        <SignInForm />
        <AccountAdds />
      </div>
    </section>
  )
}

/** Small line icons for the list below (24 grid, the app's 1.6 stroke). */
const ADD_ICONS = {
  devices: 'M3 6h12v9H3zM1 18h16M18 8h4v12h-4z',
  ladders: 'M7 3v18M17 3v18M7 7h10M7 12h10M7 17h10',
  share: 'M8 12a3 3 0 1 0 0 .01M16 6a3 3 0 1 0 0 .01M16 18a3 3 0 1 0 0 .01M10.6 10.6l2.8-2.2M10.6 13.4l2.8 2.2',
} as const
const ADDS: { icon: keyof typeof ADD_ICONS; title: string; body: string }[] = [
  { icon: 'devices', title: 'Your games on any browser', body: 'Sync on your PC, read your stats on your phone.' },
  { icon: 'ladders', title: 'Ladders with friends', body: 'Join a league and see each player’s record.' },
  { icon: 'share', title: 'A profile you can share', body: 'One link; nothing else is public.' },
]
const DAY = new Intl.DateTimeFormat('en', { month: 'short', day: 'numeric' })

/** What signing in adds, and the games already in this browser that come along. */
function AccountAdds() {
  const matches = useMatches()
  const decks = visibleDecks(useDecks())
  const source = useDataSource()
  const last = matches.reduce<string>((a, m) => (m.playedAt > a ? m.playedAt : a), '')
  return (
    <div className="panel-card signin-adds">
      <h2 className="panel-card__h">What an account adds</h2>
      <ul className="signin-adds__list">
        {ADDS.map((a) => (
          <li key={a.icon}>
            <span className="signin-adds__ic" aria-hidden="true">
              <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round"><path d={ADD_ICONS[a.icon]} /></svg>
            </span>
            <div><b>{a.title}</b><span>{a.body}</span></div>
          </li>
        ))}
      </ul>
      {/* The data this browser shows: the player's own, or the demo's while the demo switch is on (said so). */}
      {matches.length > 0 && (
        <div className="signin-kept" aria-label="Already in this browser">
          <p>{source === 'demo' ? 'Demo data is on: these are the demo’s games. Your own stay apart and are kept when you sign in.' : 'Already in this browser, and kept when you sign in'}</p>
          <dl>
            <div><dt>games</dt><dd className="num">{matches.length.toLocaleString('en')}</dd></div>
            <div><dt>decks</dt><dd className="num">{decks.length}</dd></div>
            {last && <div><dt>last match</dt><dd className="num">{DAY.format(new Date(last))}</dd></div>}
          </dl>
        </div>
      )}
    </div>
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
