// The free / paid split (owner's decision, 2026-12-03): only the AI tools (Coach, Overlay, Export)
// are paid; everything else is free. Two plans, plus a one-time Remove ads.
import { describe, expect, it } from 'vitest'
import { PLAN_NAMES, PRODUCTS, periodLabel, productById } from './products'
import { FREE, FREE_FEATURES, PRO_FEATURES } from './tiers'

describe('the free / paid split', () => {
  it('free limits exist only for the AI tools: the overlay and the deck tracker', () => {
    expect(Object.keys(FREE).sort()).toEqual(['overlayPicks', 'trackerGames'])
    expect(FREE.overlayPicks).toEqual([1])
    expect(FREE.trackerGames).toBe('first-of-event')
  })

  it('the copy says every analysis tab and every replay is free, and Pro is the overlay, tracker and exports', () => {
    const free = FREE_FEATURES.join(' | ')
    expect(free).toMatch(/Replays of every game/)
    expect(free).toMatch(/matchups, mana and hands, cards and sideboard/i)
    expect(free).toMatch(/first pick of each pack/)
    expect(free).toMatch(/first game of each Limited event/)
    const pro = PRO_FEATURES.join(' | ')
    expect(pro).toMatch(/every pick/)
    expect(pro).toMatch(/Deck tracker in every game/)
    expect(pro).toMatch(/data exports/i)
    expect(pro).toMatch(/No ads/)
    expect(pro).not.toMatch(/Replays|Matchups|analysis/i)
  })

  it('plan names live in one place and the products use them', () => {
    expect(PLAN_NAMES).toEqual({ pro: 'Pro', pro_coach: 'Pro + Coach' })
    expect(PRODUCTS.filter((p) => p.plan === 'pro').map((p) => p.name)).toEqual(['Pro', 'Pro'])
    expect(PRODUCTS.filter((p) => p.plan === 'pro_coach').map((p) => p.name)).toEqual(['Pro + Coach', 'Pro + Coach'])
  })

  it('Remove ads: $10 once, non-consumable, ad_free only, no export credits', () => {
    const p = productById('mtgac_remove_ads')!
    expect(p).toMatchObject({ name: 'Remove ads', price: '$10', cents: 1000, period: 'once', entitlements: ['ad_free'], exportCredits: 0 })
    expect(p.consumable).toBeFalsy()
    expect(p.legacy).toBeFalsy()
    expect(productById('mtgac_data_export')!.consumable).toBe(true)
  })

  it('a one-time unlock reads "one time"; a data export "per export"', () => {
    expect(periodLabel(productById('mtgac_remove_ads')!)).toBe('one time')
    expect(periodLabel(productById('mtgac_data_export')!)).toBe('per export')
    expect(periodLabel(productById('mtgac_pro_monthly')!)).toBe('per month')
    expect(periodLabel(productById('mtgac_pro_yearly')!)).toBe('per year')
  })

  it('both plans turn ads off; the old monthly Ad-free stays honored', () => {
    for (const p of PRODUCTS.filter((x) => x.plan)) expect(p.entitlements).toContain('ad_free')
    expect(productById('mtgac_adfree_monthly')).toMatchObject({ legacy: true, entitlements: ['ad_free'] })
  })
})
