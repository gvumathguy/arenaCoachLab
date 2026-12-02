import { describe, expect, it } from 'vitest'
import type { MatchGameState } from '../log/matchLog'
import { TRACKER_DRAWS, drawOdds, trackerView } from './deckTracker'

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
  return { matchId: 'm1', eventId: 'PremierDraft_TST_20260901', gameNumber: 1, deck: d, remaining: r, libraryCount, deckSize: total(d), left: libraryCount ?? total(r), over: false, ...extra }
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

  it('an empty library: no odds', () => {
    const v = trackerView(game([[3, 2]], [], 0), card)
    expect([v.left, v.landOdds, v.rows[0].odds, v.rows[0].within]).toEqual([0, 0, 0, 0])
  })
})
