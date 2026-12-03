import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { BackendAuthService } from './backendAuthService'
import { FakeAuthGateway, FakeSessionGateway } from './fakes'
import { ADMIN_SIGN_OUT_MESSAGE, BLOCK_CHECK_MS, IDLE_LIMIT_MS, IDLE_MESSAGE, LAST_INTERACTION_KEY, SessionGuard } from './sessionGuard'

const HOUR = 3_600_000

function memoryStore() {
  const m = new Map<string, string>()
  return { m, get: (k: string) => m.get(k) ?? null, set: (k: string, v: string) => void m.set(k, v), remove: (k: string) => void m.delete(k) }
}

async function setup(opts: { signedIn?: boolean; silent?: boolean; failing?: boolean; lastSeen?: number } = {}) {
  let now = Date.parse('2026-12-03T12:00:00.000Z')
  const gateway = new FakeAuthGateway()
  if (opts.signedIn !== false) gateway.restore({ uid: 'u1', email: 'p@example.com', anonymous: false, emailVerified: true, providers: ['password'] })
  const session = new FakeSessionGateway()
  session.silent = opts.silent ?? false
  session.failing = opts.failing ?? false
  const store = memoryStore()
  if (opts.lastSeen !== undefined) store.set(LAST_INTERACTION_KEY, new Date(opts.lastSeen).toISOString())
  const auth = new BackendAuthService(Promise.resolve(gateway))
  await auth.ready()
  const guard = new SessionGuard({ auth, session: Promise.resolve(session), now: () => now, store })
  const flush = async () => { for (let i = 0; i < 5; i++) await Promise.resolve() }
  await flush()
  return { gateway, session, store, auth, guard, flush, advance: (ms: number) => { now += ms }, now: () => now }
}

describe('SessionGuard: blocked accounts (live blocked_users.dart)', () => {
  beforeEach(() => vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] }))
  afterEach(() => vi.useRealTimers())

  it('lets a signed-in account in once its block check answers "not blocked"', async () => {
    const { guard, session } = await setup()
    expect(guard.view()).toEqual({ checked: true, blocked: null, suspended: null })
    expect(session.watching).toBe(1)
  })

  it('waits for the check, but at most 5 seconds (a slow or offline read lets the app in)', async () => {
    const { guard } = await setup({ silent: true })
    expect(guard.view().checked).toBe(false)
    vi.advanceTimersByTime(BLOCK_CHECK_MS)
    expect(guard.view().checked).toBe(true)
  })

  it('a failed check lets the app in', async () => {
    const { guard } = await setup({ failing: true })
    expect(guard.view()).toMatchObject({ checked: true, blocked: null })
  })

  it('nobody signed in: nothing to check, no listener', async () => {
    const { guard, session } = await setup({ signedIn: false })
    expect(guard.view().checked).toBe(true)
    expect(session.watching).toBe(0)
  })

  it('blocked while using the app: signed out at once, and the blocked page stays after the sign-out', async () => {
    const { guard, session, auth, flush } = await setup()
    session.setBlocked('u1', { reason: 'Spam in ladders' })
    await flush()
    expect(auth.user()).toBeNull()
    expect(guard.view().suspended).toEqual({ reason: 'Spam in ladders' })
    expect(guard.isBlocked()).toBe(true)
    expect(session.watching).toBe(0)
    guard.dismissSuspension()
    expect(guard.view().suspended).toBeNull()
    expect(guard.isBlocked()).toBe(false)
  })

  it('a sign-in refused as disabled shows the same page', async () => {
    const { guard } = await setup({ signedIn: false })
    guard.suspendDisabled()
    expect(guard.view().suspended).toEqual({ reason: '' })
  })

  it('signing in to an account that is not blocked clears an old suspension', async () => {
    const { guard, auth, session, flush } = await setup({ signedIn: false })
    guard.suspendDisabled()
    await auth.signInWithGoogle()
    await flush()
    expect(session.watching).toBe(1)
    expect(guard.view()).toEqual({ checked: true, blocked: null, suspended: null })
  })
})

describe('SessionGuard: an admin’s "sign out on all devices" (forceSignOutAt)', () => {
  it('signs out when the time is newer than this device’s sign-in, with the live message', async () => {
    const { guard, session, auth, flush, now } = await setup()
    session.forceSignOut('u1', now() + 1000)
    await flush()
    expect(auth.user()).toBeNull()
    expect(guard.takeMessage()).toBe(ADMIN_SIGN_OUT_MESSAGE)
    expect(guard.takeMessage()).toBeNull()
  })

  it('an older sign-out (before this device signed in) changes nothing', async () => {
    const { guard, session, auth, flush, now } = await setup()
    session.forceSignOut('u1', now() - 1000)
    await flush()
    expect(auth.user()?.uid).toBe('u1')
    expect(guard.takeMessage()).toBeNull()
  })
})

describe('SessionGuard: a day without activity (live inactivity.dart)', () => {
  it('first run: starts counting from now', async () => {
    const { store, now } = await setup()
    expect(store.get(LAST_INTERACTION_KEY)).toBe(new Date(now()).toISOString())
  })

  it('signs out at start when the last interaction is a day old, and says why once', async () => {
    const start = Date.parse('2026-12-03T12:00:00.000Z')
    const { guard, auth, store } = await setup({ lastSeen: start - IDLE_LIMIT_MS })
    expect(auth.user()).toBeNull()
    expect(store.get(LAST_INTERACTION_KEY)).toBeNull()
    expect(guard.takeMessage()).toBe(IDLE_MESSAGE)
    expect(guard.takeMessage()).toBeNull()
  })

  it('a tab left open signs out at the next check; activity keeps it signed in', async () => {
    const { guard, auth, advance } = await setup()
    advance(20 * HOUR)
    guard.touched()
    advance(20 * HOUR)
    guard.checkIdle()
    expect(auth.user()?.uid).toBe('u1')
    advance(5 * HOUR)
    guard.checkIdle()
    expect(auth.user()).toBeNull()
  })

  it('saves the time at most once a minute', async () => {
    const { guard, store, advance, now } = await setup()
    const first = store.get(LAST_INTERACTION_KEY)
    advance(30_000)
    guard.touched()
    expect(store.get(LAST_INTERACTION_KEY)).toBe(first)
    advance(31_000)
    guard.touched()
    expect(store.get(LAST_INTERACTION_KEY)).toBe(new Date(now()).toISOString())
  })

  it('signed out: never signs anyone out', async () => {
    const start = Date.parse('2026-12-03T12:00:00.000Z')
    const { guard } = await setup({ signedIn: false, lastSeen: start - 3 * IDLE_LIMIT_MS })
    guard.checkIdle()
    expect(guard.takeMessage()).toBeNull()
  })
})
