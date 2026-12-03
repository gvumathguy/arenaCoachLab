import { describe, expect, it } from 'vitest'
import type { Deck, MatchResult } from '../models'
import { deckCardStats, deckShape, mostPlayed } from './deckCards'
import { matchups } from './matchups'

let n = 0
const g = (won: boolean, x: Partial<MatchResult> = {}): MatchResult => ({ id: `g${n++}`, deckId: 'd', playedAt: `2026-12-01T00:00:${String(n).padStart(2, '0')}Z`, won, opponentColors: [], turns: 6, drawn: [], opening: [], cast: [], ...x })

describe('deckCardStats', () => {
  it('win rate when drawn, when not drawn and the gap, over the games that have card detail', () => {
    const games = [
      g(true, { drawn: ['Bolt'] }), g(true, { drawn: ['Bolt'] }), g(false, { drawn: ['Bolt'] }),
      g(false, { drawn: [] }), g(false, { drawn: [] }), g(false, { drawn: [] }),
      // No card detail (a match the log gave only a result for): counts for nothing here.
      { ...g(true), drawn: undefined, opening: undefined, cast: undefined },
    ]
    const s = deckCardStats(games)
    expect(s.games).toBe(6)
    const bolt = s.cards.find((c) => c.card === 'Bolt')!
    expect(bolt).toMatchObject({ drawn: 3, notDrawn: 3, winRateNotDrawn: 0 })
    expect(bolt.winRateDrawn).toBeCloseTo(2 / 3)
    expect(bolt.impact).toBeCloseTo(2 / 3)
  })

  it('win rate when the card is in the opening hand', () => {
    const s = deckCardStats([g(true, { drawn: ['Bolt'], opening: ['Bolt'] }), g(false, { drawn: ['Bolt'], opening: ['Bolt'] }), g(true, { drawn: ['Bolt'] })])
    expect(s.cards[0]).toMatchObject({ opened: 2, winRateOpened: 0.5, drawn: 3 })
  })

  it('counts every cast, the games it was cast in, and the games it sat in hand uncast', () => {
    const s = deckCardStats([
      g(true, { drawn: ['Bolt', 'Titan'], cast: ['Bolt', 'Bolt'] }),
      g(false, { drawn: ['Bolt', 'Titan'], cast: ['Bolt'] }),
    ])
    const by = Object.fromEntries(s.cards.map((c) => [c.card, c]))
    expect(by.Bolt).toMatchObject({ casts: 3, castGames: 2, winRateCast: 0.5, stuck: 0 })
    expect(by.Titan).toMatchObject({ casts: 0, castGames: 0, winRateCast: null, stuck: 2 })
  })

  it('a game saved before casts were kept is not read as "never cast"', () => {
    const s = deckCardStats([{ ...g(true, { drawn: ['Titan'] }), cast: undefined, opening: undefined }])
    expect(s.cards[0]).toMatchObject({ stuck: 0, castGames: 0, opened: 0, winRateOpened: null })
  })
})

describe('mostPlayed', () => {
  it('lists cast cards by times cast, then games drawn, then name; never a card that was not cast', () => {
    const games = [g(true, { drawn: ['A', 'B', 'C'], cast: ['B', 'B', 'A'] }), g(false, { drawn: ['A', 'C'], cast: ['A'] })]
    expect(mostPlayed(deckCardStats(games)).map((c) => [c.card, c.casts])).toEqual([['A', 2], ['B', 2]])
  })
})

describe('deckShape', () => {
  const deck: Pick<Deck, 'cards'> = {
    cards: [
      { name: 'Forest', count: 24, colors: [], type: 'land' },
      { name: 'Elf', count: 4, colors: ['G'], type: 'creature', manaValue: 1 },
      { name: 'Hybrid', count: 2, colors: ['G', 'W'], type: 'creature', manaValue: 2 },
      { name: 'Wurm', count: 2, colors: ['G'], type: 'creature', manaValue: 7 },
      { name: 'Mystery', count: 1, colors: [], type: 'other' },
    ],
  }
  it('counts nonland copies per mana value, 6 and up together', () => {
    const s = deckShape(deck)
    expect(s.curve).toEqual([0, 4, 2, 0, 0, 0, 2])
    expect(s).toMatchObject({ total: 33, lands: 24, spells: 9, unknown: 1 })
    expect(s.avgManaValue).toBeCloseTo((4 + 4 + 14) / 8)
  })
  it('shares colors among colored spells, a two-color card half to each', () => {
    expect(deckShape(deck).colors).toEqual([{ color: 'W', share: 1 / 8 }, { color: 'G', share: 7 / 8 }])
  })
  it('takes a missing mana value from the lookup (decks saved before costs were kept)', () => {
    expect(deckShape(deck, (c) => (c.name === 'Mystery' ? 3 : undefined)).curve[3]).toBe(1)
  })
})

describe('matchups', () => {
  it('carries the record and the post-board games behind each rate', () => {
    const vs = (won: boolean, x: Partial<MatchResult> = {}) => g(won, { opponentColors: ['U'], ...x })
    const [m] = matchups([vs(true), vs(false, { postBoard: true }), vs(false, { draw: true })])
    expect(m).toMatchObject({ archetype: 'Mono-Blue', games: 3, wins: 1, losses: 1, draws: 1, postBoardGames: 1 })
  })
})
