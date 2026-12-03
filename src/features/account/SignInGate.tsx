import { useEffect, useSyncExternalStore, type ReactNode } from 'react'
import { useLocation } from 'react-router'
import { useServices, useUser } from '../../core/services/appServices'
import { CHECK_EVERY_MS, type SessionGuard, type SessionView } from '../../core/services/backend/sessionGuard'
import { BlockedPage } from './BlockedPage'
import { SignInScreen } from './SignInScreen'
import './signin.css'

/**
 * Pages anyone may open with the backend on: a shared profile and a ladder's
 * invite page (the live app serves both without a sign-in). The landing and
 * the site pages are other HTML files and never pass through here.
 */
export function isPublicPath(pathname: string): boolean {
  const p = pathname.split('/').filter(Boolean)
  return p[0] === 'app' && p.length === 3 && (p[1] === 'u' || p[1] === 'ladders')
}

const NO_VIEW: SessionView = { checked: true, blocked: null, suspended: null }
const none = () => () => {}

/**
 * With the backend on, a sign-in is required, as in the live app: a
 * signed-out visitor sees the sign-in screen and nothing of the app, then the
 * page they were going to (the address never changes). A blocked account sees
 * the blocked page. Off (the in-browser fakes, guests allowed), it renders the
 * app untouched.
 */
export function SignInGate({ children }: { children: ReactNode }) {
  const { auth } = useServices()
  return auth.guests === false ? <Gate>{children}</Gate> : <>{children}</>
}

function Gate({ children }: { children: ReactNode }) {
  const { auth, session, accountSettings } = useServices()
  const { pathname } = useLocation()
  const user = useUser()
  const ready = useSyncExternalStore(auth.subscribe, () => auth.isReady?.() ?? true)
  const view = useSyncExternalStore(session?.subscribe ?? none, session?.view ?? (() => NO_VIEW))
  const settingsReady = useSyncExternalStore(accountSettings?.subscribe ?? none, () => accountSettings?.ready() ?? true)
  useActivity(session, user != null)

  if (isPublicPath(pathname)) return <>{children}</>
  if (!ready) return <Loading />
  if (!user) return view.suspended ? <BlockedPage info={view.suspended} signedOut /> : <SignInScreen />
  if (view.blocked) return <BlockedPage info={view.blocked} />
  if (!view.checked || !settingsReady) return <Loading />
  return <>{children}</>
}

/** Clicks, taps, scrolls and key presses count as activity; an open tab checks for a day without any. */
function useActivity(session: SessionGuard | undefined, signedIn: boolean) {
  useEffect(() => {
    if (!session || !signedIn) return
    const touched = () => session.touched()
    const check = () => { if (document.visibilityState !== 'hidden') session.checkIdle() }
    const events = ['pointerdown', 'keydown', 'wheel', 'touchstart'] as const
    for (const e of events) window.addEventListener(e, touched, { passive: true, capture: true })
    document.addEventListener('visibilitychange', check)
    const timer = setInterval(check, CHECK_EVERY_MS)
    return () => {
      for (const e of events) window.removeEventListener(e, touched, { capture: true })
      document.removeEventListener('visibilitychange', check)
      clearInterval(timer)
    }
  }, [session, signedIn])
}

function Loading() {
  return (
    <main className="signin signin--loading" aria-busy="true">
      <p role="status" className="muted">Loading your account…</p>
    </main>
  )
}
