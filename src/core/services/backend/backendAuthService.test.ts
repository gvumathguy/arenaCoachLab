import { describe, expect, it } from 'vitest'
import { AuthError } from '../accountService'
import { BackendAuthService, authErrorMessage } from './backendAuthService'
import { FakeAuthGateway } from './fakes'
import { GatewayError, type AuthGateway } from './gateway'

function setup() {
  const gateway = new FakeAuthGateway()
  const deleted: string[] = []
  const auth = new BackendAuthService(Promise.resolve(gateway), { onDelete: (uid) => deleted.push(uid) })
  return { gateway, auth, deleted }
}

describe('BackendAuthService', () => {
  it('asks the server once per sign-in whether the account is an admin (verified email on the Admins list)', async () => {
    const { auth, gateway } = setup()
    gateway.adminEmails.add('player@gmail.example')
    await auth.ready()
    await auth.signInWithGoogle()
    await new Promise((r) => setTimeout(r, 0))
    expect(auth.user()?.admin).toBe(true)
    auth.signOut()
    await auth.createAccount('a@example.com', 'secret-one')
    await new Promise((r) => setTimeout(r, 0))
    // an unverified email is never checked, and never an admin
    expect(auth.user()?.admin).toBe(false)
    expect(gateway.adminChecks).toHaveLength(1)
  })

  it('a verified account not on the list is not an admin', async () => {
    const { auth, gateway } = setup()
    await auth.ready()
    await auth.signInWithGoogle()
    await new Promise((r) => setTimeout(r, 0))
    expect(auth.user()?.admin).toBe(false)
    expect(gateway.adminChecks).toHaveLength(1)
  })

  it('starts signed out and follows the backend’s sign-in state', async () => {
    const { auth, gateway } = setup()
    let n = 0
    auth.subscribe(() => n++)
    expect(auth.user()).toBeNull()
    await auth.ready()
    await Promise.resolve()
    n = 0
    await gateway.createAccount('a@example.com', 'secret-one')
    expect(auth.user()).toMatchObject({ email: 'a@example.com', anonymous: false, admin: false, createdAt: '2026-12-02T00:00:00.000Z' })
    expect(n).toBe(1)
  })

  it('returns the same user object until it changes (screens read it through a store hook)', async () => {
    const { auth } = setup()
    await auth.createAccount('a@example.com', 'secret-one')
    expect(auth.user()).toBe(auth.user())
  })

  it('creates an account, signs out and signs back in to the same account', async () => {
    const { auth } = setup()
    const made = await auth.createAccount(' a@example.com ', 'secret-one')
    auth.signOut()
    await auth.ready()
    expect(auth.user()).toBeNull()
    const back = await auth.signIn('a@example.com', 'secret-one')
    expect(back.uid).toBe(made.uid)
  })

  it('says what went wrong in the live app’s words', async () => {
    const { auth } = setup()
    await auth.createAccount('a@example.com', 'secret-one')
    await expect(auth.signIn('a@example.com', 'nope')).rejects.toThrow(new AuthError('Wrong email or password.', 'invalid-credential'))
    await expect(auth.createAccount('a@example.com', 'secret-one')).rejects.toThrow('An account with that email already exists. Sign in instead.')
    await expect(auth.sendPasswordReset('nope')).rejects.toBeInstanceOf(AuthError)
    expect(authErrorMessage('weak-password')).toBe('Choose a stronger password (at least 6 characters).')
    expect(authErrorMessage('made-up-code')).toBe('Sign-in failed (made-up-code).')
    expect(authErrorMessage('popup-closed-by-user')).toBe('Sign-in was cancelled.')
  })

  it('signs in with Google, and can add a password to that account', async () => {
    const { auth } = setup()
    const u = await auth.signInWithGoogle()
    expect(u).toMatchObject({ email: 'player@gmail.example', displayName: 'Lab Player', anonymous: false })
    await auth.setPassword('secret-one')
    auth.signOut()
    expect((await auth.signIn('player@gmail.example', 'secret-one')).uid).toBe(u.uid)
  })

  it('asks for 8 characters before anything is sent', async () => {
    const { auth, gateway } = setup()
    let calls = 0
    const create = gateway.createAccount.bind(gateway)
    gateway.createAccount = (e, p) => { calls++; return create(e, p) }
    await expect(auth.createAccount('b@example.com', 'seven77')).rejects.toThrow(new AuthError('Use at least 8 characters for the password.'))
    expect(calls).toBe(0)
    await auth.signInWithGoogle()
    await expect(auth.setPassword('seven77')).rejects.toThrow('Use at least 8 characters for the password.')
  })

  it('a reset for an address with no account looks the same as one with: nothing is given away', async () => {
    const { auth, gateway } = setup()
    gateway.sendPasswordReset = async () => { throw new GatewayError('user-not-found') }
    await expect(auth.sendPasswordReset('nobody@example.com')).resolves.toBeUndefined()
    expect(auth.real).toBe(true)
  })

  it('sends a password reset', async () => {
    const { auth, gateway } = setup()
    await auth.sendPasswordReset(' a@example.com ')
    expect(gateway.resets).toEqual(['a@example.com'])
  })

  it('has no guest accounts: a sign-in is required, as in the live app', () => {
    const { auth } = setup()
    expect(auth.guests).toBe(false)
    expect(() => auth.continueAsGuest()).toThrow(AuthError)
    expect(auth.user()).toBeNull()
  })

  it('deletes the account on the server, then this browser’s copy of the data', async () => {
    const { auth, gateway, deleted } = setup()
    const u = await auth.createAccount('a@example.com', 'secret-one')
    await auth.deleteAccount()
    expect(gateway.deleted).toEqual([u.uid])
    expect(deleted).toEqual([u.uid])
    expect(auth.user()).toBeNull()
  })

  it('says the user is gone before the local clean-up runs (nothing may reach for the deleted account)', async () => {
    const gateway = new FakeAuthGateway()
    // A backend that reports the sign-out late.
    gateway.deleteAccount = async () => {}
    const seen: (string | undefined)[] = []
    const order: string[] = []
    const auth = new BackendAuthService(Promise.resolve(gateway), { onDelete: () => { seen.push(auth.user()?.uid); order.push('clean-up') } })
    await auth.createAccount('a@example.com', 'secret-one')
    auth.subscribe(() => { if (!auth.user()) order.push('signed out') })
    await auth.deleteAccount()
    expect(seen).toEqual([undefined])
    expect(order).toEqual(['signed out', 'clean-up'])
  })

  it('keeps the account and the data when the server delete fails', async () => {
    const { auth, gateway, deleted } = setup()
    await auth.createAccount('a@example.com', 'secret-one')
    gateway.deleteAccount = async () => { throw new GatewayError('unavailable') }
    await expect(auth.deleteAccount()).rejects.toThrow('Could not delete your account')
    expect(deleted).toEqual([])
    expect(auth.user()).not.toBeNull()
  })

  it('reports a backend that could not start instead of hanging', async () => {
    const auth = new BackendAuthService(Promise.reject<AuthGateway>(new Error('refused')))
    await expect(auth.signIn('a@example.com', 'secret-one')).rejects.toThrow('Accounts are unavailable right now.')
    expect(auth.user()).toBeNull()
  })

  describe('the way back from Google’s page (getRedirectResult)', () => {
    it('signs the player in when the page returns from a Google sign-in, before it says it is ready', async () => {
      const gateway = new FakeAuthGateway()
      gateway.pendingRedirect = 'google'
      let touched = 0
      const auth = new BackendAuthService(Promise.resolve(gateway), { onRedirectSignIn: () => touched++ })
      expect(auth.isReady()).toBe(false)
      await auth.ready()
      expect(auth.isReady()).toBe(true)
      // A sign-in counts as activity for the day-idle check.
      expect(touched).toBe(1)
      expect(auth.user()).toMatchObject({ email: 'player@gmail.example' })
      expect(auth.takeRedirectError()).toBeNull()
    })

    it('a failed return is said once on the sign-in screen, in the live app’s words', async () => {
      const gateway = new FakeAuthGateway()
      gateway.pendingRedirect = 'error'
      const auth = new BackendAuthService(Promise.resolve(gateway))
      await auth.ready()
      expect(auth.user()).toBeNull()
      expect(auth.takeRedirectError()).toMatchObject({ code: 'account-exists-with-different-credential', message: 'That email already uses another sign-in method. Sign in with that one.' })
      expect(auth.takeRedirectError()).toBeNull()
    })

    it('no redirect: nothing happens, and a saved session is picked up', async () => {
      const gateway = new FakeAuthGateway()
      gateway.restore({ uid: 'kept', email: 'k@example.com', anonymous: false, emailVerified: true, providers: ['password'] })
      const auth = new BackendAuthService(Promise.resolve(gateway))
      await auth.ready()
      expect(auth.user()?.uid).toBe('kept')
      expect(auth.takeRedirectError()).toBeNull()
    })
  })

  it('keeps the backend’s error code on the error (a disabled account shows the blocked page)', async () => {
    const { auth, gateway } = setup()
    await auth.createAccount('b@example.com', 'secret-one')
    auth.signOut()
    gateway.disabled.add('b@example.com')
    await expect(auth.signIn('b@example.com', 'secret-one')).rejects.toMatchObject({ code: 'user-disabled', message: 'This account has been disabled.' })
  })

  it('a sign-in that was signed out again before it finished (a block seen at once) leaves nobody signed in', async () => {
    const { auth, gateway } = setup()
    await auth.createAccount('c@example.com', 'secret-one')
    auth.signOut()
    await auth.ready()
    const off = gateway.onChange((u) => { if (u) void gateway.signOut() })
    await expect(auth.signIn('c@example.com', 'secret-one')).rejects.toMatchObject({ code: 'signed-out' })
    expect(auth.user()).toBeNull()
    off()
  })
})
