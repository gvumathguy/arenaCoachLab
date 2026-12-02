import { describe, expect, it } from 'vitest'
import type { MatchGameState } from '../log/matchLog'
import { TRACKER_DRAWS, drawOdds, faceResolver, trackerView } from './deckTracker'

const CARDS: Record<number, { name: string; typeLine: string; manaValue: number; colors: ('W' | 'U' | 'B' | 'R' | 'G')[]; manaCost?: string }> = {
  1: { name: 'Plains', typeLine: 'Basic Land — Plains', manaValue: 0, colors: [] },
  2: { name: 'Plains', typeLine: 'Basic Land — Plains', manaValue: 0, colors: [] }, // another art, the same card
  3: { name: 'Sunlance Recruit', typeLine: 'Creature — Soldier', manaValue: 1, colors: ['W'], manaCost: '{W}' },
  4: { name: 'Emberglass Wyrm', typeLine: 'Creature — Dragon', manaValue: 5, colors: ['R'], manaCost: '{4}{R}' },
  5: { name: 'Brightfield Squire', typeLine: 'Creature — Knight', manaValue: 2, colors: ['W'], manaCost: '{1}{W}' },
}
const card = (id: number) => CARDS[id]
const game = (deck: [number, number][], remaining: [number, number][], libraryCount: number | null, extra: Partial<MatchGameState> = {}): MatchGameState => {
  const d = new Map(deck)
  const r = new Map(remaining)
  const total = (m: Map<number, number>) => [...m.values()].reduce((a, b) => a + b, 0)
  return { matchId: 'm1', eventId: 'PremierDraft_TST_20260901', gameNumber: 1, deck: d, remaining: r, libraryCount, deckSize: total(d), left: libraryCount ?? total(r), unaccounted: libraryCount == null ? 0 : total(r) - libraryCount, over: false, ...extra }
}

describe('drawOdds', () => {
  it('the next draw: copies over cards left', () => {
    expect(drawOdds(2, 4)).toBe(0.5)
    expect(drawOdds(0, 30)).toBe(0)
    expect(drawOdds(3, 0)).toBe(0)
  })
  it('within several draws: at least one copy (without replacement)', () => {
    // 1 − (2/4 × 1/3) = 5/6
    expect(drawOdds(2, 4, 2)).toBeCloseTo(5 / 6, 10)
    // 17 lands in 33 cards, three draws: 1 − (16×15×14)/(33×32×31)
    expect(drawOdds(17, 33, 3)).toBeCloseTo(1 - (16 * 15 * 14) / (33 * 32 * 31), 10)
    // Fewer cards left than draws: every card left is drawn.
    expect(drawOdds(1, 2, 3)).toBe(1)
    // More copies counted than Arena says are left (a card hidden elsewhere): never above 1.
    expect(drawOdds(5, 3)).toBe(1)
  })
})

describe('trackerView', () => {
  it('each card with what is left and its odds; lands last, then by mana value and name; printings of one card merged', () => {
    const v = trackerView(game([[1, 3], [2, 2], [3, 2], [4, 1], [5, 2]], [[1, 2], [2, 2], [3, 1], [5, 2]], 7), card)
    expect(v.rows.map((r) => `${r.left}/${r.total} ${r.name}`)).toEqual(['1/2 Sunlance Recruit', '2/2 Brightfield Squire', '0/1 Emberglass Wyrm', '4/5 Plains'])
    expect([v.left, v.deckSize, v.lands, v.spells]).toEqual([7, 10, 4, 3])
    expect(v.landOdds).toBeCloseTo(4 / 7, 10)
    expect(v.draws).toBe(TRACKER_DRAWS)
    expect(v.landWithin).toBeCloseTo(drawOdds(4, 7, TRACKER_DRAWS), 10)
    const squire = v.rows[1]
    expect(squire.odds).toBeCloseTo(2 / 7, 10)
    expect(squire.within).toBeCloseTo(drawOdds(2, 7, TRACKER_DRAWS), 10)
    expect(v.rows[2].odds).toBe(0)
    expect(v.rows[3].land).toBe(true)
    expect(squire.manaCost).toBe('{1}{W}')
  })

  it('a card the list does not know keeps a placeholder name and counts as a spell', () => {
    const v = trackerView(game([[99, 2]], [[99, 2]], 2), card)
    expect(v.rows[0].name).toBe('Card #99')
    expect([v.lands, v.spells]).toEqual([0, 2])
  })

  it('before Arena’s first count, cards left is the deck less the cards seen; game number and over pass through', () => {
    const v = trackerView(game([[1, 2], [3, 2]], [[1, 2], [3, 1]], null, { gameNumber: 2, over: true }), card)
    expect([v.left, v.gameNumber, v.over]).toEqual([3, 2, true])
  })

  it('exact when the cards counted as left match Arena’s library count', () => {
    const v = trackerView(game([[1, 2], [3, 2]], [[1, 2], [3, 1]], 3), card)
    expect(v.approximate).toBe(false)
  })

  it('more cards counted as left than Arena says are in the library: odds over the larger number, marked approximate, never a false 100%', () => {
    // One card of ours is out of the library unseen (face down, say): 4 counted, 3 in the library.
    const v = trackerView(game([[1, 2], [3, 2]], [[1, 2], [3, 2]], 3), card)
    expect(v.approximate).toBe(true)
    expect(v.left).toBe(3)
    expect(v.rows[0].odds).toBeCloseTo(2 / 4, 10)
    expect(v.landOdds).toBeCloseTo(2 / 4, 10)
    // The only card counted, with fewer in the library than counted: still not "certain".
    const one = trackerView(game([[3, 3]], [[3, 3]], 2), card)
    expect(one.rows[0].odds).toBe(1) // every card left is this card, whichever are missing
    const two = trackerView(game([[1, 1], [3, 3]], [[1, 1], [3, 3]], 3), card)
    expect(two.rows[0].odds).toBeCloseTo(3 / 4, 10)
  })

  it('fewer counted than Arena’s count (a copy mistaken for a card) is approximate too', () => {
    const v = trackerView(game([[1, 2], [3, 2]], [[1, 1], [3, 1]], 3), card)
    expect(v.approximate).toBe(true)
  })

  it('an empty library: no odds', () => {
    const v = trackerView(game([[3, 2]], [], 0), card)
    expect([v.left, v.landOdds, v.rows[0].odds, v.rows[0].within]).toEqual([0, 0, 0, 0])
  })
})

describe('faceResolver', () => {
  const names: Record<number, string> = { 10: 'Fable of the Mirror-Breaker // Reflection of Kiki-Jiki', 11: 'Reflection of Kiki-Jiki', 12: 'Brazen Borrower', 13: 'Brazen Borrower // Petty Theft', 14: 'Shock' }
  const face = faceResolver((id) => (names[id] ? { name: names[id] } : undefined))
  it('finds the deck card a face belongs to by name: a back face, a whole card named by one half, and the same name under another id', () => {
    expect(face(11, new Map([[10, 1]]))).toBe(10)
    expect(face(13, new Map([[12, 2]]))).toBe(12)
    expect(face(12, new Map([[13, 2]]))).toBe(13)
  })
  it('gives nothing for a card that is not in the deck, or one the list does not know', () => {
    expect(face(14, new Map([[10, 1]]))).toBeUndefined()
    expect(face(99, new Map([[10, 1]]))).toBeUndefined()
  })
})

