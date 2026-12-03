import { afterEach, describe, expect, it } from 'vitest'
import { LocalAuthService, LocalSubscriptionService } from './accountService'
import { COMPLIMENTARY_LABEL, withComplimentary, type ComplimentarySource } from './complimentary'
import { Listeners } from './listeners'
import { coachAllowance } from '../coachQuota'
import { COACH_WEEKLY } from '../billing/products'

afterEach(() => localStorage.clear())

class Switch implements ComplimentarySource {
  on = false
  private l = new Listeners()
  complimentary = () => this.on
  subscribe = (fn: () => void) => this.l.subscribe(fn)
  set(v: boolean) {
    this.on = v
    this.l.notify()
  }
}

async function make() {
  const auth = new LocalAuthService()
  await auth.createAccount('friend@example.com', 'longpassword')
  const src = new Switch()
  const billing = withComplimentary(new LocalSubscriptionService(auth), src)
  return { billing, src }
}

describe('withComplimentary', () => {
  it('passes everything through for an account not on the list', async () => {
    const { billing } = await make()
    expect(billing.complimentary?.()).toBe(false)
    expect([...billing.entitlements()]).toEqual([])
    expect(billing.offersPurchases()).toBe(true)
    expect(billing.canStartTrial()).toBe(true)
    expect(billing.planLabel()).toBe('Free')
    expect(billing.useExportCredit()).toBe(false)
  })

  it('grants every paid entitlement to a Free User, with nothing to buy and no trial', async () => {
    const { billing, src } = await make()
    src.set(true)
    expect(billing.complimentary?.()).toBe(true)
    expect([...billing.entitlements()].sort()).toEqual(['ad_free', 'coach', 'export_pack', 'limited_overlay', 'pro'])
    for (const e of ['ad_free', 'limited_overlay', 'export_pack', 'coach', 'pro'] as const) expect(billing.has(e)).toBe(true)
    expect(billing.offersPurchases()).toBe(false)
    expect(billing.canStartTrial()).toBe(false)
    expect(billing.trialActive()).toBe(false)
    expect(billing.planLabel()).toBe(COMPLIMENTARY_LABEL)
    expect(billing.useExportCredit()).toBe(true)
    billing.startTrial()
    expect(billing.state().trial).toBeNull()
    expect(coachAllowance(billing)).toMatchObject({ limit: COACH_WEEKLY.proCoach, period: 'week' })
  })

  it('tells listeners and gives a new plan snapshot when the list answer changes (React re-renders)', async () => {
    const { billing, src } = await make()
    let n = 0
    billing.subscribe(() => n++)
    const before = billing.state()
    src.set(true)
    expect(n).toBe(1)
    const after = billing.state()
    expect(after).not.toBe(before)
    expect(billing.state()).toBe(after) // stable while nothing changes
    src.set(false)
    expect(billing.state()).not.toBe(after)
  })
})
