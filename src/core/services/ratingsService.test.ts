import { describe, expect, it, vi } from 'vitest'
import { BundledRatingsService, cardQuality } from './ratingsService'
import { rankPack } from '../log/draftLog'
import { suggestBuild } from '../draft/landPlan'

describe('card quality', () => {
  it('uses win rate when drawn against the baseline, else pick order, clamped', () => {
    expect(cardQuality({ gih: 0.6 }, 0.55)).toBeCloseTo(5)
    expect(cardQuality({ gih: 0.3 }, 0.55)).toBe(-10)
    expect(cardQuality({ ata: 1.5 })).toBeCloseTo(5.5)
    expect(cardQuality({ ata: 14 })).toBe(-7)
    expect(cardQuality(undefined)).toBe(0)
  })
  it('a strong card climbs over a curve-perfect weak one', () => {
    const pack = [{ grpId: 1, name: 'Weak', colors: ['R'], manaValue: 3, type: 'creature' }, { grpId: 2, name: 'Bomb', colors: ['R'], manaValue: 5, type: 'creature' }]
    const q = (c: { name: string }) => cardQuality(c.name === 'Bomb' ? { gih: 0.66 } : { gih: 0.5 }, 0.55)
    expect(rankPack(pack, [], {}).map((c) => c.name)).toEqual(['Weak', 'Bomb'])
    expect(rankPack(pack, [], { quality: q }).map((c) => c.name)).toEqual(['Bomb', 'Weak'])
  })
  it('the suggested build keeps the better cards', () => {
    const pool = Array.from({ length: 30 }, (_, i) => ({ grpId: i, name: `C${i}`, colors: ['R' as const], manaValue: 3, manaCost: '{2}{R}', type: 'creature' }))
    const q = (c: { name: string }) => (c.name === 'C29' ? 10 : 0)
    expect(suggestBuild(pool, 17).spells.some((c) => c.name === 'C29')).toBe(false)
    expect(suggestBuild(pool, 17, q).spells.some((c) => c.name === 'C29')).toBe(true)
  })
})

describe('BundledRatingsService', () => {
  it('loads a set once, upper-cased, and remembers a missing one', async () => {
    const fetch = vi.fn(async (u: string) => (u.endsWith('FRA.json') ? { ok: true, json: async () => ({ set: 'FRA', cards: { A: { gih: 0.6 } }, baseline: 0.55 }) } : { ok: false, json: async () => ({}) }))
    const r = new BundledRatingsService({ fetch })
    expect((await r.load('fra'))?.cards.A.gih).toBe(0.6)
    await r.load('FRA')
    expect(r.get('FRA')?.baseline).toBe(0.55)
    expect(await r.load('ZZZ')).toBeUndefined()
    await r.load('ZZZ')
    expect(fetch).toHaveBeenCalledTimes(2)
  })
})
