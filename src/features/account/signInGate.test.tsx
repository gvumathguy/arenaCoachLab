import { act, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'
import { createFakeServices, type AppServices } from '../../core/services/appServices'
import { AccountSettings } from '../../core/services/backend/accountSettings'
import { BackendAuthService } from '../../core/services/backend/backendAuthService'
import { FakeAuthGateway, FakeSessionGateway, MemoryPlayerCloud } from '../../core/services/backend/fakes'
import { IDLE_LIMIT_MS, LAST_INTERACTION_KEY, SessionGuard } from '../../core/services/backend/sessionGuard'
import { renderApp } from '../../test/renderApp'
import { isPublicPath } from './SignInGate'

/** The app's services with the backend on (sign-in required), on in-memory fakes. */
function backendServices(opts: { signedIn?: boolean; redirect?: 'google' | 'error' | 'disabled'; lastSeen?: number; silentBlockCheck?: boolean; gatewayFails?: boolean } = {}) {
  localStorage.removeItem(LAST_INTERACTION_KEY)
  const gateway = new FakeAuthGateway()
  if (opts.redirect) gateway.pendingRedirect = opts.redirect === 'google' ? 'google' : 'error'
  gateway.redirectDisabled = opts.redirect === 'disabled'
  if (opts.signedIn) gateway.restore({ uid: 'u1', email: 'p@example.com', anonymous: false, emailVerified: true, providers: ['password'] })
  if (opts.lastSeen !== undefined) localStorage.setItem(LAST_INTERACTION_KEY, new Date(opts.lastSeen).toISOString())
  const sessions = new FakeSessionGateway()
  sessions.silent = opts.silentBlockCheck ?? false
  const cloud = new MemoryPlayerCloud()
  cloud.seed('u1', { user: { tutorialDone: true } })
  const base = createFakeServices({ stepMs: 0, delayMs: 0 })
  const auth = new BackendAuthService(opts.gatewayFails ? Promise.reject(new Error('Firebase failed to load')) : Promise.resolve(gateway))
  const session = new SessionGuard({ auth, session: Promise.resolve(sessions) })
  const accountSettings = new AccountSettings({ cloud: Promise.resolve(cloud), auth, settings: base.settings })
  const services: AppServices = { ...base, auth, session, accountSettings }
  return { services, gateway, sessions, auth, session }
}

const signInHeading = () => screen.queryByRole('heading', { level: 1, name: 'Sign in' })

describe('flag off (the shipped site): nothing changes', () => {
  it('signed out, every page opens as before; no sign-in screen in front', async () => {
    renderApp('/app/settings')
    expect(await screen.findByRole('heading', { level: 1, name: /Settings/ })).toBeInTheDocument()
    expect(signInHeading()).toBeNull()
  })
})

describe('the sign-in gate (backend on: sign-in required, as live)', () => {
  it('knows which pages are public: shared profiles and ladder invites', () => {
    expect(isPublicPath('/app/u/abc123')).toBe(true)
    expect(isPublicPath('/app/ladders/lad-1')).toBe(true)
    expect(isPublicPath('/app/ladders/lad-1/players/p1')).toBe(false)
    expect(isPublicPath('/app/ladders')).toBe(false)
    expect(isPublicPath('/app')).toBe(false)
    expect(isPublicPath('/app/decks/ember-rush')).toBe(false)
  })

  it('a signed-out visitor sees only the sign-in screen, then lands where they were going', async () => {
    const { services, gateway } = backendServices()
    await gateway.createAccount('p@example.com', 'secret-one')
    await gateway.signOut()
    renderApp('/app/decks/ember-rush', services)
    expect(await screen.findByRole('heading', { level: 1, name: 'Sign in' })).toBeInTheDocument()
    expect(screen.getByText('Your decks, win rates and an AI coach, on every device.')).toBeInTheDocument()
    expect(screen.queryByRole('navigation')).toBeNull()
    expect(screen.queryByText(/Ember Rush/)).toBeNull()
    await userEvent.type(screen.getByLabelText('Email'), 'p@example.com')
    await userEvent.type(screen.getByLabelText('Password'), 'secret-one')
    await userEvent.click(screen.getByRole('button', { name: 'Sign in' }))
    expect(await screen.findByRole('heading', { level: 1, name: /Ember Rush/ })).toBeInTheDocument()
  })

  it('a shared profile opens without signing in', async () => {
    const { services } = backendServices()
    renderApp('/app/u/nobody-here', services)
    await act(async () => { await services.auth.ready?.() })
    expect(signInHeading()).toBeNull()
  })

  it('wrong password: the live message and the hint for Google accounts', async () => {
    const { services } = backendServices()
    renderApp('/app', services)
    await userEvent.type(await screen.findByLabelText('Email'), 'nobody@example.com')
    await userEvent.type(screen.getByLabelText('Password'), 'whatever-1')
    await userEvent.click(screen.getByRole('button', { name: 'Sign in' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('Wrong email or password. If you signed up with Google, use Continue with Google, or tap Forgot password to create a password.')
  })

  it('creating an account asks for the password twice and 8 characters', async () => {
    const { services } = backendServices()
    renderApp('/app', services)
    await userEvent.click(await screen.findByRole('button', { name: 'New here? Create an account' }))
    expect(screen.getByRole('heading', { level: 1, name: 'Create your account' })).toBeInTheDocument()
    await userEvent.type(screen.getByLabelText('Email'), 'new@example.com')
    await userEvent.type(screen.getByLabelText('Password'), 'short')
    await userEvent.type(screen.getByLabelText('Confirm password'), 'other')
    await userEvent.click(screen.getByRole('button', { name: 'Create account' }))
    expect(screen.getByText('Use at least 8 characters')).toBeInTheDocument()
    expect(screen.getByText('Passwords don’t match')).toBeInTheDocument()
    await userEvent.clear(screen.getByLabelText('Password'))
    await userEvent.clear(screen.getByLabelText('Confirm password'))
    await userEvent.type(screen.getByLabelText('Password'), 'long-enough')
    await userEvent.type(screen.getByLabelText('Confirm password'), 'long-enough')
    await userEvent.click(screen.getByRole('button', { name: 'Create account' }))
    // A new account goes to the setup tutorial, as live.
    expect(await screen.findByRole('heading', { level: 1, name: 'Welcome to Arena Coach' })).toBeInTheDocument()
  })

  it('reset: sends the link and says so, back on Sign in', async () => {
    const { services, gateway } = backendServices()
    renderApp('/app', services)
    await userEvent.click(await screen.findByRole('button', { name: 'Forgot password?' }))
    expect(screen.getByRole('heading', { level: 1, name: 'Reset your password' })).toBeInTheDocument()
    expect(screen.queryByLabelText('Password')).toBeNull()
    await userEvent.type(screen.getByLabelText('Email'), 'p@example.com')
    await userEvent.click(screen.getByRole('button', { name: 'Send reset link' }))
    expect(await screen.findByRole('status')).toHaveTextContent('Check p@example.com for a link to reset your password.')
    expect(screen.getByRole('heading', { level: 1, name: 'Sign in' })).toBeInTheDocument()
    expect(gateway.resets).toEqual(['p@example.com'])
  })

  it('Continue with Google signs in', async () => {
    const { services } = backendServices()
    services.settings.set({ showTutorial: false })
    renderApp('/app/settings', services)
    await userEvent.click(await screen.findByRole('button', { name: 'Continue with Google' }))
    expect(await screen.findByRole('heading', { level: 1, name: /Settings/ })).toBeInTheDocument()
  })

  it('back from Google’s page with an error: said on the sign-in screen', async () => {
    const { services } = backendServices({ redirect: 'error' })
    renderApp('/app', services)
    expect(await screen.findByRole('alert')).toHaveTextContent('That email already uses another sign-in method. Sign in with that one.')
  })

  it('after a day without activity: signed out, and the sign-in screen says why', async () => {
    const { services } = backendServices({ signedIn: true, lastSeen: Date.now() - IDLE_LIMIT_MS - 1000 })
    renderApp('/app', services)
    expect(await screen.findByText('You were signed out after a day without activity. Sign in again to continue.')).toHaveAttribute('role', 'status')
    expect(signInHeading()).toBeInTheDocument()
  })

  it('back after two days, signed out: signing in through the screen opens the app, not the idle message', async () => {
    const { services, gateway } = backendServices({ lastSeen: Date.now() - 2 * IDLE_LIMIT_MS })
    await gateway.createAccount('p@example.com', 'secret-one')
    await gateway.signOut()
    services.settings.set({ showTutorial: false })
    renderApp('/app/settings', services)
    await userEvent.type(await screen.findByLabelText('Email'), 'p@example.com')
    await userEvent.type(screen.getByLabelText('Password'), 'secret-one')
    await userEvent.keyboard('{Enter}')
    expect(await screen.findByRole('heading', { level: 1, name: /Settings/ })).toBeInTheDocument()
    expect(screen.queryByText(/after a day without activity/)).toBeNull()
  })

  it('back after two days through Google’s redirect: the app, not the idle message', async () => {
    const { services } = backendServices({ redirect: 'google', lastSeen: Date.now() - 2 * IDLE_LIMIT_MS })
    services.settings.set({ showTutorial: false })
    renderApp('/app/settings', services)
    expect(await screen.findByRole('heading', { level: 1, name: /Settings/ })).toBeInTheDocument()
    expect(services.auth.user()).not.toBeNull()
  })

  it('back from Google’s page refused because the account is disabled: the blocked page', async () => {
    const { services } = backendServices({ redirect: 'disabled' })
    renderApp('/app', services)
    expect(await screen.findByRole('main', { name: 'Your account has been blocked' })).toBeInTheDocument()
  })

  it('the gate stays closed when the backend fails to load', async () => {
    const { services } = backendServices({ gatewayFails: true })
    renderApp('/app/settings', services)
    expect(await screen.findByRole('heading', { level: 1, name: 'Sign in' })).toBeInTheDocument()
    expect(screen.queryByRole('heading', { level: 1, name: /Settings/ })).toBeNull()
    expect(screen.queryByRole('navigation')).toBeNull()
  })

  it('the loading screen stays up until the block check answers', async () => {
    const { services, sessions } = backendServices({ signedIn: true, silentBlockCheck: true })
    services.settings.set({ showTutorial: false })
    renderApp('/app/settings', services)
    await act(async () => { await services.auth.ready?.() })
    expect(screen.getByText('Loading your account…')).toBeInTheDocument()
    expect(screen.queryByRole('heading', { level: 1, name: /Settings/ })).toBeNull()
    act(() => sessions.setBlocked('u1', null))
    expect(await screen.findByRole('heading', { level: 1, name: /Settings/ })).toBeInTheDocument()
  })

  it('blocked while signed in: the blocked page, with the reason, until Back to sign in', async () => {
    const { services, sessions, auth } = backendServices({ signedIn: true })
    renderApp('/app/settings', services)
    expect(await screen.findByRole('heading', { level: 1, name: /Settings/ })).toBeInTheDocument()
    act(() => sessions.setBlocked('u1', { reason: 'Spam in ladders' }))
    const page = await screen.findByRole('main', { name: 'Your account has been blocked' })
    expect(within(page).getByText('Reason: Spam in ladders')).toBeInTheDocument()
    expect(within(page).getByRole('link', { name: 'schroederssoftwaresolutions@gmail.com' })).toHaveAttribute('href', expect.stringMatching(/^mailto:schroederssoftwaresolutions@gmail\.com\?subject=/))
    expect(within(page).getByText('You can’t sign in, write support tickets or share your profile while it is blocked.')).toBeInTheDocument()
    expect(auth.user()).toBeNull()
    await userEvent.click(within(page).getByRole('button', { name: 'Back to sign in' }))
    expect(signInHeading()).toBeInTheDocument()
  })

  it('a sign-in refused because the account is disabled shows the blocked page', async () => {
    const { services, gateway } = backendServices()
    await gateway.createAccount('b@example.com', 'secret-one')
    await gateway.signOut()
    gateway.disabled.add('b@example.com')
    renderApp('/app', services)
    await userEvent.type(await screen.findByLabelText('Email'), 'b@example.com')
    await userEvent.type(screen.getByLabelText('Password'), 'secret-one')
    await userEvent.click(screen.getByRole('button', { name: 'Sign in' }))
    expect(await screen.findByRole('main', { name: 'Your account has been blocked' })).toBeInTheDocument()
  })
})
