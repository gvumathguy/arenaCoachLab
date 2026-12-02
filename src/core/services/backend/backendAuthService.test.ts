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
  it('starts signed out and follows the backend’s sign-in state', async () => {
    const { auth, gateway } = setup()
    let n = 0
    auth.subscribe(() => n++)
    expect(auth.user()).toBeNull()
    await auth.ready()
    await gateway.createAccount('a@example.com', 'secret1')
    expect(auth.user()).toMatchObject({ email: 'a@example.com', anonymous: false, admin: false, createdAt: '2026-12-02T00:00:00.000Z' })
    expect(n).toBe(1)
  })

  it('returns the same user object until it changes (screens read it through a store hook)', async () => {
    const { auth } = setup()
    await auth.createAccount('a@example.com', 'secret1')
    expect(auth.user()).toBe(auth.user())
  })

  it('creates an account, signs out and signs back in to the same account', async () => {
    const { auth } = setup()
    const made = await auth.createAccount(' a@example.com ', 'secret1')
    auth.signOut()
    await auth.ready()
    expect(auth.user()).toBeNull()
    const back = await auth.signIn('a@example.com', 'secret1')
    expect(back.uid).toBe(made.uid)
  })

  it('says what went wrong in the live app’s words', async () => {
    const { auth } = setup()
    await auth.createAccount('a@example.com', 'secret1')
    await expect(auth.signIn('a@example.com', 'nope')).rejects.toThrow(new AuthError('Wrong email or password.'))
    await expect(auth.createAccount('a@example.com', 'secret1')).rejects.toThrow('An account with that email already exists. Sign in instead.')
    await expect(auth.createAccount('b@example.com', '123')).rejects.toThrow('Choose a stronger password (at least 6 characters).')
    await expect(auth.sendPasswordReset('nope')).rejects.toBeInstanceOf(AuthError)
    expect(authErrorMessage('made-up-code')).toBe('Sign-in failed (made-up-code).')
    expect(authErrorMessage('popup-closed-by-user')).toBe('Sign-in was cancelled.')
  })

  it('signs in with Google, and can add a password to that account', async () => {
    const { auth } = setup()
    const u = await auth.signInWithGoogle()
    expect(u).toMatchObject({ email: 'player@gmail.example', displayName: 'Lab Player', anonymous: false })
    await auth.setPassword('secret1')
    auth.signOut()
    expect((await auth.signIn('player@gmail.example', 'secret1')).uid).toBe(u.uid)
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
    const u = await auth.createAccount('a@example.com', 'secret1')
    await auth.deleteAccount()
    expect(gateway.deleted).toEqual([u.uid])
    expect(deleted).toEqual([u.uid])
    expect(auth.user()).toBeNull()
  })

  it('keeps the account and the data when the server delete fails', async () => {
    const { auth, gateway, deleted } = setup()
    await auth.createAccount('a@example.com', 'secret1')
    gateway.deleteAccount = async () => { throw new GatewayError('unavailable') }
    await expect(auth.deleteAccount()).rejects.toThrow('Could not delete your account')
    expect(deleted).toEqual([])
    expect(auth.user()).not.toBeNull()
  })

  it('reports a backend that could not start instead of hanging', async () => {
    const auth = new BackendAuthService(Promise.reject<AuthGateway>(new Error('refused')))
    await expect(auth.signIn('a@example.com', 'secret1')).rejects.toThrow('Accounts are unavailable right now.')
    expect(auth.user()).toBeNull()
  })
})
