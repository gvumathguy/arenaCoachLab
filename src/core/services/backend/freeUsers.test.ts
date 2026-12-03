import { describe, expect, it } from 'vitest'
import { FakeAuthGateway, FakeFreeUsersGateway } from './fakes'
import { FreeUserCheck, freeUserNamesMatch } from './freeUsers'
import type { RemoteUser } from './gateway'

const user = (over: Partial<RemoteUser> = {}): RemoteUser => ({ uid: 'u1', email: 'Friend@Example.com', anonymous: false, emailVerified: true, providers: ['password'], ...over })

function setup(listed: string[] = ['friend@example.com']) {
  const auth = new FakeAuthGateway()
  const list = new FakeFreeUsersGateway(listed)
  const check = new FreeUserCheck({ auth: Promise.resolve(auth), freeUsers: Promise.resolve(list) })
  return { auth, list, check }
}

async function signIn(auth: FakeAuthGateway, u: RemoteUser) {
  auth.restore(u)
  auth.emit(u)
}

describe('freeUserNamesMatch (live billing_store.dart)', () => {
  it('matches the email in a Names array, ignoring case and spaces; nothing else', () => {
    expect(freeUserNamesMatch(['a@b.co', ' Friend@Example.com '], 'friend@example.COM')).toBe(true)
    expect(freeUserNamesMatch('friend@example.com', 'friend@example.com')).toBe(true)
    expect(freeUserNamesMatch(['a@b.co'], 'friend@example.com')).toBe(false)
    expect(freeUserNamesMatch(['friend@example.com'], '')).toBe(false)
    expect(freeUserNamesMatch(['friend@example.com'], undefined)).toBe(false)
    expect(freeUserNamesMatch(undefined, 'friend@example.com')).toBe(false)
    expect(freeUserNamesMatch([1, null], 'friend@example.com')).toBe(false)
  })
})

describe('FreeUserCheck', () => {
  it('unlocks a listed user with a verified email, asking with the lowercased email and the email as typed', async () => {
    const { auth, list, check } = setup()
    await Promise.resolve()
    await signIn(auth, user())
    await check.whenIdle()
    expect(check.complimentary()).toBe(true)
    expect(list.asked).toEqual(['Friend@Example.com'])
  })

  it('runs again on a refresh (a restored session) and stays unlocked', async () => {
    const { auth } = setup()
    auth.restore(user())
    const again = new FreeUserCheck({ auth: Promise.resolve(auth), freeUsers: Promise.resolve(new FakeFreeUsersGateway(['friend@example.com'])) })
    await again.whenIdle()
    expect(again.complimentary()).toBe(true)
  })

  it('never asks for an unverified email, and stays free', async () => {
    const { auth, list, check } = setup()
    await Promise.resolve()
    await signIn(auth, user({ emailVerified: false }))
    await check.whenIdle()
    expect(check.complimentary()).toBe(false)
    expect(list.asked).toEqual([])
  })

  it('keeps an unlisted user free', async () => {
    const { auth, check } = setup(['someone@else.com'])
    await Promise.resolve()
    await signIn(auth, user())
    await check.whenIdle()
    expect(check.complimentary()).toBe(false)
  })

  it('fails closed when the query fails (denied, offline)', async () => {
    const { auth, list, check } = setup()
    list.fail = true
    await Promise.resolve()
    await signIn(auth, user())
    await check.whenIdle()
    expect(check.complimentary()).toBe(false)
  })

  it('locks again on sign-out, and an answer for the previous account never unlocks the next', async () => {
    const { auth, list, check } = setup()
    await Promise.resolve()
    await signIn(auth, user())
    await check.whenIdle()
    expect(check.complimentary()).toBe(true)
    let changes = 0
    check.subscribe(() => changes++)
    await auth.signOut()
    expect(check.complimentary()).toBe(false)
    expect(changes).toBeGreaterThan(0)
    // A slow answer for a listed account lands after a switch to an unlisted one.
    list.hold = true
    await signIn(auth, user())
    await signIn(auth, user({ uid: 'u2', email: 'nobody@example.com' }))
    list.release()
    await check.whenIdle()
    expect(check.complimentary()).toBe(false)
  })
})
