import { describe, expect, it } from 'vitest'
import { compEntitlements } from '../billing/products'
import { LocalAuthService, LocalSubscriptionService } from './accountService'
import { CompDirectory, FakeAdminService } from './adminService'
import { LocalTicketService } from './ticketService'

function comp(initial: unknown) {
  let v = initial
  const fns = new Set<() => void>()
  return { get: () => v, subscribe: (fn: () => void) => { fns.add(fn); return () => fns.delete(fn) }, set: (x: unknown) => { v = x; fns.forEach((f) => f()) } }
}

describe('complimentary plans (users/{uid}.compPlan)', () => {
  it('grants the plan’s entitlements, failing closed for any other value', () => {
    expect(compEntitlements('pro').sort()).toEqual(['ad_free', 'export_pack', 'limited_overlay', 'pro'])
    expect(compEntitlements('pro_coach').sort()).toEqual(['ad_free', 'coach', 'export_pack', 'limited_overlay', 'pro'])
    for (const bad of ['gold', 'PRO', true, 1, null, undefined, {}]) expect(compEntitlements(bad)).toEqual([])
  })

  it('composes with the subscription service: entitlements, the label, only while signed in', async () => {
    const auth = new LocalAuthService()
    const c = comp('pro')
    const billing = new LocalSubscriptionService(auth, { comp: c })
    expect(billing.has('pro')).toBe(false) // signed out: fail closed
    await auth.createAccount('p@example.com', 'longpassword')
    expect(billing.has('limited_overlay')).toBe(true)
    expect(billing.has('coach')).toBe(false)
    expect(billing.planLabel()).toBe('Complimentary Pro (granted by an admin)')
    c.set('pro_coach')
    expect(billing.has('coach')).toBe(true)
    c.set('platinum')
    expect(billing.has('pro')).toBe(false)
    expect(billing.compPlan()).toBeUndefined()
    expect(billing.planLabel()).toBe('Free')
  })

  it('the fake admin service grants and revokes for admins only; the directory follows', async () => {
    const auth = new LocalAuthService()
    const tickets = new LocalTicketService({ auth, demo: true })
    const admin = new FakeAdminService({ auth, tickets })
    await expect(admin.setCompPlan('u001', 'pro')).rejects.toThrow('Admins only.')
    await auth.createAccount('admin@arenacoach.lab', 'longpassword')
    const dir = new CompDirectory(admin, () => auth.user()?.uid)
    await dir.ensureLoaded()
    expect(dir.get('u003')?.plan).toBe('pro')
    await dir.set('u001', 'pro_coach')
    expect(dir.get('u001')).toMatchObject({ plan: 'pro_coach', by: auth.user()!.uid })
    expect((await admin.compPlans(['u001', 'u002'])).u001.plan).toBe('pro_coach')
    await dir.set('u001', null)
    expect(dir.get('u001')).toBeUndefined()
    expect(await admin.compPlans(['u001'])).toEqual({})
  })
})
