import { describe, expect, it, vi } from 'vitest'
import { BundledCardService, InMemoryCardService } from './cardService'
import { cardType, scryfallImageUrl } from '../cards/cardInfo'

const res = (status: number, body: unknown) => ({ ok: status >= 200 && status < 300, status, json: async () => body })

describe('BundledCardService', () => {
  it('loads the bundled list and looks cards up by id and name', async () => {
    const fetch = vi.fn(async (u: string) =>
      u.endsWith('cards.json') ? res(200, { '1': ['Lightning Strike', 'Instant', 2, 'R'], '2': ['Fable of the Mirror-Breaker // Reflection of Kiki-Jiki', 'Enchantment — Saga // Enchantment Creature — Goblin Shaman', 3, 'R'] }) : res(200, { 'Lightning Strike': '{1}{R}' }),
    )
    const s = new BundledCardService({ fetch, minGapMs: 0 })
    await s.ready()
    expect(s.byId(1)).toMatchObject({ name: 'Lightning Strike', colors: ['R'], manaCost: '{1}{R}', manaValue: 2 })
    expect(s.byName('lightning strike')?.grpId).toBe(1)
    expect(s.byName('Fable of the Mirror-Breaker')?.grpId).toBe(2)
  })

  it('asks Scryfall for ids the list lacks, once per missing id', async () => {
    const fetch = vi.fn(async (u: string) => {
      if (u.endsWith('.json')) return res(200, {})
      if (u.endsWith('/7')) return res(200, { name: 'New Card', type_line: 'Creature — Elf', cmc: 1, mana_cost: '{G}', colors: ['G'] })
      return res(404, {})
    })
    const s = new BundledCardService({ fetch, minGapMs: 0 })
    const got = await s.resolve([7, 8, 8])
    expect(got.get(7)).toMatchObject({ name: 'New Card', colors: ['G'] })
    expect(got.has(8)).toBe(false)
    await s.resolve([8])
    expect(fetch.mock.calls.filter(([u]) => u.endsWith('/8'))).toHaveLength(1)
  })

  it('remembers what Scryfall had no card (a day) or no cost (a week) for across visits, so a fresh visit’s first Sync stays fast', async () => {
    localStorage.clear()
    const fetch = vi.fn(async (u: string) => {
      if (u.endsWith('cards.json')) return res(200, { '5': ['Odd Card', 'Sorcery', 0, ''] })
      if (u.endsWith('.json')) return res(200, {})
      if (u.endsWith('/5')) return res(200, { name: 'Odd Card', type_line: 'Sorcery', cmc: 0 }) // no mana_cost anywhere
      return res(404, {})
    })
    let now = Date.parse('2026-12-02T12:00:00Z')
    const visit = () => new BundledCardService({ fetch, minGapMs: 0, now: () => now })
    await visit().resolve([5, 9])
    const asked = () => fetch.mock.calls.filter(([u]) => u.includes('api.scryfall.com')).length
    expect(asked()).toBe(2)
    await visit().resolve([5, 9]) // next visit: nothing asked again
    expect(asked()).toBe(2)
    now += 2 * 86_400_000 // two days later: asks about the missing card again (new sets arrive), not the cost
    await visit().resolve([5, 9])
    expect(asked()).toBe(3)
    now += 6 * 86_400_000 // over a week: asks about the cost again too
    await visit().resolve([5, 9])
    expect(asked()).toBe(5)
    localStorage.clear()
  })

  it('a network error is not remembered as missing', async () => {
    localStorage.clear()
    let online = false
    const fetch = vi.fn(async (u: string) => {
      if (u.endsWith('.json')) return res(200, {})
      if (!online) throw new Error('offline')
      return res(200, { name: 'Back Online', type_line: 'Instant', cmc: 1, mana_cost: '{U}', colors: ['U'] })
    })
    await new BundledCardService({ fetch, minGapMs: 0 }).resolve([11])
    online = true
    expect((await new BundledCardService({ fetch, minGapMs: 0 }).resolve([11])).get(11)?.name).toBe('Back Online')
    localStorage.clear()
  })

  it('knows which cards have flash, from flash.json', async () => {
    const fetch = vi.fn(async (u: string) => (u.endsWith('flash.json') ? res(200, { ids: [79464] }) : u.endsWith('cards.json') ? res(200, { '79464': ['The Wandering Emperor', 'Legendary Planeswalker — Kaito', 4, 'W'] }) : res(200, {})))
    const s = new BundledCardService({ fetch, minGapMs: 0 })
    await s.ready()
    expect(s.hasFlash?.(79464)).toBe(true)
    expect(s.hasFlash?.(1)).toBe(false)
  })

  it('survives a failed list load', async () => {
    const s = new BundledCardService({ fetch: async () => { throw new Error('offline') }, minGapMs: 0 })
    await expect(s.ready()).resolves.toBeUndefined()
    expect(s.byId(1)).toBeUndefined()
  })
})

it('buckets type lines', () => {
  expect(cardType('Basic Land — Mountain')).toBe('land')
  expect(cardType('Legendary Creature — Human')).toBe('creature')
  expect(cardType('Instant')).toBe('spell')
  expect(cardType(undefined)).toBe('other')
})

it('builds Scryfall image urls', () => {
  expect(scryfallImageUrl('Fable // Kiki', true)).toContain('face=back')
  expect(new InMemoryCardService([{ grpId: 1, name: 'X', colors: [] }]).byName('x')?.grpId).toBe(1)
})

it('fills in the cost of a known card the bundled list lacks (Alchemy A- cards) from Scryfall, once', async () => {
  const fetch = vi.fn(async (u: string) => {
    if (u.endsWith('cards.json')) return res(200, { '99': ['A-Goldspan Dragon', 'Creature — Dragon', 5, 'R'], '5': ['Mountain', 'Basic Land — Mountain', 0, ''] })
    if (u.endsWith('mana_costs.json')) return res(200, {})
    if (u.endsWith('/arena/99')) return res(200, { name: 'A-Goldspan Dragon', type_line: 'Creature — Dragon', cmc: 4, mana_cost: '{2}{R}{R}', colors: ['R'] })
    return res(404, {})
  })
  const s = new BundledCardService({ fetch, minGapMs: 0 })
  const got = await s.resolve([99, 5])
  expect(got.get(99)).toMatchObject({ name: 'A-Goldspan Dragon', manaCost: '{2}{R}{R}', manaValue: 4 })
  expect(s.byName('A-Goldspan Dragon')?.manaCost).toBe('{2}{R}{R}')
  await s.resolve([99, 5])
  expect(fetch.mock.calls.filter(([u]) => u.includes('/arena/')).map(([u]) => u)).toEqual(['https://api.scryfall.com/cards/arena/99'])
})
