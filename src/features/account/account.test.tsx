import { act, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it } from 'vitest'
import { renderApp } from '../../test/renderApp'
import { playerServices } from '../../test/playerServices'
import { LocalAuthService, LocalSubscriptionService } from '../../core/services/accountService'

afterEach(() => localStorage.clear())

describe('accounts', () => {
  it('validates, creates an account, signs out and back in', async () => {
    const auth = new LocalAuthService()
    await expect(auth.createAccount('bad', 'longpassword')).rejects.toThrow(/valid email/)
    await expect(auth.createAccount('a@b.co', 'short')).rejects.toThrow(/8 characters/)
    const u = await auth.createAccount('a@b.co', 'longpassword')
    expect(u).toMatchObject({ email: 'a@b.co', anonymous: false, admin: false })
    await expect(auth.createAccount('a@b.co', 'longpassword')).rejects.toThrow(/already/)
    auth.signOut()
    await expect(auth.signIn('a@b.co', 'wrongpassword')).rejects.toThrow(/Wrong/)
    expect((await auth.signIn('A@B.co', 'longpassword')).uid).toBe(u.uid)
  })

  it('a guest who creates an account keeps their uid', async () => {
    const auth = new LocalAuthService()
    const g = auth.continueAsGuest()
    expect((await auth.createAccount('g@b.co', 'longpassword')).uid).toBe(g.uid)
  })

  it('offers no guest option when the backend requires a sign-in', async () => {
    const { createFakeServices } = await import('../../core/services/appServices')
    const { BackendAuthService } = await import('../../core/services/backend/backendAuthService')
    const { FakeAuthGateway } = await import('../../core/services/backend/fakes')
    const fake = createFakeServices({ stepMs: 0, delayMs: 0 })
    renderApp('/app/account', { ...fake, auth: new BackendAuthService(Promise.resolve(new FakeAuthGateway())) })
    expect(await screen.findByRole('button', { name: 'Continue with Google' })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Continue as guest' })).toBeNull()
  })

  it('admins come from the allowlist', async () => {
    const auth = new LocalAuthService()
    expect((await auth.createAccount('admin@arenacoach.lab', 'longpassword')).admin).toBe(true)
  })

  it('deleting an account forgets it and calls onDelete', async () => {
    const deleted: string[] = []
    const auth = new LocalAuthService({ onDelete: (uid) => deleted.push(uid) })
    const u = await auth.createAccount('d@b.co', 'longpassword')
    await auth.deleteAccount()
    expect(deleted).toEqual([u.uid])
    expect(auth.user()).toBeNull()
    await expect(auth.signIn('d@b.co', 'longpassword')).rejects.toThrow()
  })

  it('deleting the account in the app resets the ladders and their saved copy', async () => {
    const { createAppServices } = await import('../../core/services/appServices')
    const { LADDERS_KEY } = await import('../../core/services/ladderService')
    const svc = createAppServices()
    await svc.auth.createAccount('e@b.co', 'longpassword')
    await svc.ladders.setLocked('office', true)
    expect(localStorage.getItem(LADDERS_KEY)).not.toBeNull()
    await svc.auth.deleteAccount()
    expect(svc.ladders.get('office')!.locked).toBe(false)
    expect(localStorage.getItem(LADDERS_KEY)).toBeNull()
  })

  it('deleting the account in the app forgets the support tickets kept in this browser', async () => {
    const { createAppServices } = await import('../../core/services/appServices')
    const { TICKETS_KEY } = await import('../../core/services/ticketService')
    const svc = createAppServices()
    svc.decks.setSource?.('player')
    await svc.auth.createAccount('t@b.co', 'longpassword')
    await svc.tickets.submit({ category: 'bug', subject: 'Mine', body: 'b', contactMethod: 'chat' })
    expect(localStorage.getItem(TICKETS_KEY)).toContain('Mine')
    await svc.auth.deleteAccount()
    expect(localStorage.getItem(TICKETS_KEY)).toBeNull()
  })

  it('in the app, an issue written while demo data shows stays with the demo (never the player’s store or account)', async () => {
    const { createAppServices } = await import('../../core/services/appServices')
    const { TICKETS_KEY } = await import('../../core/services/ticketService')
    const svc = createAppServices()
    svc.decks.setSource?.('demo')
    await svc.tickets.submit({ category: 'bug', subject: 'On demo', body: 'b', contactMethod: 'chat' })
    expect(localStorage.getItem(TICKETS_KEY)).toBeNull()
    svc.decks.setSource?.('player')
    let mine: { subject: string }[] = []
    svc.tickets.watchMine((l) => { mine = l })()
    expect(mine.map((t) => t.subject)).not.toContain('On demo')
  })
})

describe('billing', () => {
  it('fails closed when signed out and grants entitlements on purchase', async () => {
    const auth = new LocalAuthService()
    const b = new LocalSubscriptionService(auth)
    expect(b.has('coach')).toBe(false)
    expect(await b.purchase('mtgac_coach_monthly')).toBe('signed-out')
    auth.continueAsGuest()
    expect(await b.purchase('mtgac_all_yearly')).toBe('ok')
    // An earlier plan: still honored, and it includes Pro.
    expect([...b.entitlements()].sort()).toEqual(['ad_free', 'coach', 'export_pack', 'limited_overlay', 'pro'])
    expect(b.state().exportCredits).toBe(50)
    b.cancel('mtgac_all_yearly')
    expect(b.has('coach')).toBe(false)
  })

  it('the trial runs once, for three days, with one export', () => {
    let now = Date.parse('2026-12-01T00:00:00Z')
    const auth = new LocalAuthService()
    auth.continueAsGuest()
    const b = new LocalSubscriptionService(auth, { clock: () => now })
    expect(b.canStartTrial()).toBe(true)
    b.startTrial()
    expect(b.trialActive()).toBe(true)
    expect(b.state().exportCredits).toBe(1)
    expect(b.canStartTrial()).toBe(false)
    now += 3 * 86_400_000 + 1
    expect(b.trialActive()).toBe(false)
    expect(b.useExportCredit()).toBe(true)
    expect(b.useExportCredit()).toBe(false)
  })

  it('Remove ads is kept for good, once, without blocking the trial', async () => {
    const auth = new LocalAuthService()
    const b = new LocalSubscriptionService(auth)
    await auth.createAccount('r@b.co', 'longpassword')
    expect(await b.purchase('mtgac_remove_ads')).toBe('ok')
    expect(await b.purchase('mtgac_remove_ads')).toBe('ok')
    expect(b.state().products).toEqual(['mtgac_remove_ads'])
    expect([...b.entitlements()]).toEqual(['ad_free'])
    expect(b.state().exportCredits).toBe(0)
    expect(b.planLabel()).toBe('Free, no ads')
    expect(b.canStartTrial()).toBe(true)
    auth.signOut()
    expect(b.has('ad_free')).toBe(false)
    await auth.signIn('r@b.co', 'longpassword')
    expect(b.has('ad_free')).toBe(true)
    // A data export is used up, not kept.
    await b.purchase('mtgac_data_export')
    expect(b.state().products).toEqual(['mtgac_remove_ads'])
    expect(b.state().exportCredits).toBe(1)
  })

  it('plans are kept per account', async () => {
    const auth = new LocalAuthService()
    const b = new LocalSubscriptionService(auth)
    await auth.createAccount('p@b.co', 'longpassword')
    await b.purchase('mtgac_adfree_monthly')
    auth.signOut()
    expect(b.has('ad_free')).toBe(false)
    await auth.signIn('p@b.co', 'longpassword')
    expect(b.has('ad_free')).toBe(true)
  })
})

describe('account screens', () => {
  it('signs up from the Account page and the top bar shows the email', async () => {
    renderApp('/app/account')
    expect(screen.getByRole('link', { name: 'Sign in' })).toBeInTheDocument()
    await userEvent.click(screen.getByRole('radio', { name: 'Create account' }))
    await userEvent.type(screen.getByLabelText('Email'), 'new@player.co')
    await userEvent.type(screen.getByLabelText('Password'), 'longpassword')
    await userEvent.click(screen.getByRole('button', { name: 'Create account' }))
    expect(await screen.findByRole('link', { name: 'new@player.co' })).toBeInTheDocument()
  })

  it('Sign in says what an account adds and what is already in this browser', async () => {
    renderApp('/app/account')
    expect(await screen.findByText('Keep your games, ladders and profile with you on any browser.')).toBeInTheDocument()
    expect(screen.queryByText('Account', { selector: '.phead__sub' })).not.toBeInTheDocument()
    const adds = screen.getByRole('heading', { name: 'What an account adds' }).parentElement!
    for (const t of ['Your games on any browser', 'Ladders with friends', 'A profile you can share']) expect(within(adds).getByText(t)).toBeInTheDocument()
    // Demo data is on in tests: the box says so, with the demo's counts.
    const kept = screen.getByLabelText('Already in this browser')
    expect(kept).toHaveTextContent(/Demo data is on/)
    expect(kept).toHaveTextContent(/games/)
    expect(kept).toHaveTextContent(/last match/)
  })

  it('Sign in hides the box when this browser has no games', async () => {
    const services = playerServices({ decks: [], matches: [] })
    services.decks.setSource('player')
    renderApp('/app/account', services)
    expect(await screen.findByRole('heading', { name: 'What an account adds' })).toBeInTheDocument()
    expect(screen.queryByLabelText('Already in this browser')).not.toBeInTheDocument()
  })

  it('Plans shows Free, Pro and Pro + Coach; buying Pro unlocks the overlay and hides ads', async () => {
    const { services } = renderApp('/app/plans')
    services.auth.continueAsGuest()
    expect(await screen.findByRole('heading', { name: 'Free' })).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'Pro + Coach' })).toBeInTheDocument()
    expect(screen.queryByRole('heading', { name: 'Ad-free' })).not.toBeInTheDocument() // earlier plans aren't offered
    await userEvent.click(screen.getByRole('radio', { name: 'Yearly' }))
    const card = screen.getByRole('heading', { name: 'Pro' }).closest('li')!
    expect(card).toHaveTextContent('$69')
    await userEvent.click(within(card as HTMLElement).getByRole('button', { name: /Subscribe/ }))
    expect(within(card as HTMLElement).getByText('Active')).toBeInTheDocument()
    expect(services.billing.has('limited_overlay')).toBe(true)
    expect(services.billing.has('ad_free')).toBe(true)
    expect(services.billing.has('coach')).toBe(false)
  })

  it('someone on an earlier plan sees it, with its price, and keeps what it was sold with', async () => {
    const { services } = renderApp('/app/plans')
    await act(async () => {
      services.auth.continueAsGuest()
      await services.billing.purchase('mtgac_limited_overlay_monthly')
    })
    const earlier = await screen.findByRole('heading', { name: 'Your earlier plans' })
    expect(earlier.closest('.panel-card')).toHaveTextContent('Limited Overlay · $9.99 per month')
    // Honored as sold: the overlay, so no free-overlay lock.
    expect(services.billing.has('limited_overlay')).toBe(true)
  })

  it('free players are offered Remove ads; it goes once ads are off from any source', async () => {
    const { services } = renderApp('/app/plans')
    await act(async () => services.auth.continueAsGuest())
    const once = await screen.findByRole('heading', { name: 'Remove ads' })
    const box = once.closest('.panel-card') as HTMLElement
    expect(box).toHaveTextContent('$10')
    expect(box).toHaveTextContent('one time')
    await userEvent.click(within(box).getByRole('button', { name: /Remove ads for \$10/ }))
    expect(services.billing.has('ad_free')).toBe(true)
    expect(screen.queryByRole('heading', { name: 'Remove ads' })).toBeNull()
    expect(screen.getByText(/Ads are off for good/)).toBeInTheDocument()
  })

  it('Remove ads is not offered to a Pro subscriber or to someone signed out', async () => {
    const a = renderApp('/app/plans')
    expect(await screen.findByText(/Sign in to see plans/)).toBeInTheDocument()
    expect(screen.queryByRole('heading', { name: 'Remove ads' })).toBeNull()
    a.unmount()
    const { services } = renderApp('/app/plans')
    await act(async () => {
      services.auth.continueAsGuest()
      await services.billing.purchase('mtgac_pro_monthly')
    })
    expect(await screen.findByRole('heading', { name: 'Pro + Coach' })).toBeInTheDocument()
    expect(screen.queryByRole('heading', { name: 'Remove ads' })).toBeNull()
  })

  it('the ad offers the one-time Remove ads to someone who can buy', async () => {
    const a = renderApp('/app')
    const ad = await screen.findByRole('complementary', { name: 'Advertisement' })
    expect(within(ad).queryByRole('link')).toBeNull() // signed out: no purchase offer
    a.unmount()
    const { services } = renderApp('/app')
    await act(async () => services.auth.continueAsGuest())
    const ad2 = await screen.findByRole('complementary', { name: 'Advertisement' })
    expect(within(ad2).getByRole('link', { name: 'Remove ads for $10, once' })).toHaveAttribute('href', '/app/plans')
  })

  it('shows an ad on the dashboard for free users', async () => {
    renderApp('/app')
    expect(await screen.findByRole('complementary', { name: 'Advertisement' })).toBeInTheDocument()
  })
})

describe('Lab tester mode', () => {
  it('unlocks every plan without signing in, and turns off cleanly', async () => {
    const { LocalSettingsStore } = await import('../../core/services/settingsStore')
    const settings = new LocalSettingsStore()
    const auth = new LocalAuthService()
    const b = new LocalSubscriptionService(auth, { allAccess: { get: () => settings.get().labAllAccess !== false, subscribe: settings.subscribe } })
    expect(settings.get().labAllAccess).toBe(true)
    expect([...b.entitlements()].sort()).toEqual(['ad_free', 'coach', 'export_pack', 'limited_overlay', 'pro'])
    expect(b.planLabel()).toBe('Lab tester: everything included')
    expect(b.state().products).toContain('mtgac_procoach_yearly')
    expect(b.state()).toBe(b.state()) // stable for React
    expect(b.useExportCredit()).toBe(true)
    let changed = 0
    b.subscribe(() => changed++)
    settings.set({ labAllAccess: false })
    expect(changed).toBeGreaterThan(0)
    expect(b.has('limited_overlay')).toBe(false)
    expect(b.planLabel()).toBe('Signed out')
  })

  it('the app’s services start with it on; the test services never use it', async () => {
    const { createAppServices, createFakeServices } = await import('../../core/services/appServices')
    expect(createAppServices().billing.has('limited_overlay')).toBe(true)
    expect(createFakeServices().billing.has('limited_overlay')).toBe(false)
  })
})
