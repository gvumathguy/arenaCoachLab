import { describe, expect, it } from 'vitest'
import { FIXTURE_DECKS, FIXTURE_MATCHES, SYNC_NEW_MATCHES } from './fixtures'

describe('fixtures', () => {
  const all = [...FIXTURE_MATCHES, ...SYNC_NEW_MATCHES]
  it('has 5 decks', () => expect(FIXTURE_DECKS).toHaveLength(5))
  it('every match points at a real deck', () => {
    const ids = new Set(FIXTURE_DECKS.map((d) => d.id))
    for (const x of all) expect(ids.has(x.deckId)).toBe(true)
  })
  it('every deck has at least one match', () => {
    for (const d of FIXTURE_DECKS) expect(FIXTURE_MATCHES.some((x) => x.deckId === d.id)).toBe(true)
  })
  it('match ids are unique', () => expect(new Set(all.map((x) => x.id)).size).toBe(all.length))
  it('constructed decks have 60 cards and Limited decks 40', () => {
    for (const d of FIXTURE_DECKS) {
      const n = d.cards.reduce((sum, c) => sum + c.count, 0)
      expect(n, d.name).toBe(d.format === 'Limited' ? 40 : 60)
    }
  })
  it('sync adds 6 matches', () => expect(SYNC_NEW_MATCHES).toHaveLength(6))
})
