// The edges of every threshold the deck page's card numbers and suggestions use.
import { describe, expect, it } from 'vitest'
import type { CardEntry, Deck, DeckSnapshot, MatchResult } from '../models'
import { MIN_NOT_DRAWN, deckCardStats } from './deckCards'
import { deckStrategy } from './deckStrategy'
import { cardTips, deckSwaps, swapInsight } from './deckSwaps'

const card = (name: string, count: number, type: CardEntry['type'], manaValue: number, x: Partial<CardEntry> = {}): CardEntry => ({ name, count, colors: ['R'], type, manaValue, ...x })
let n = 0
const g = (won: boolean, drawn: string[], x: Partial<MatchResult> = {}): MatchResult => ({ id: `g${n++}`, deckId: 'd', playedAt: '2026-12-01T00:00:00Z', won, opponentColors: [], turns: 6, drawn, opening: [], cast: drawn, ...x })
/** `w` wins and `l` losses with `cards` drawn. */
const games = (w: number, l: number, cards: string[], x: Partial<MatchResult> = {}) => [...Array.from({ length: w }, () => g(true, cards, x)), ...Array.from({ length: l }, () => g(false, cards, x))]

const deck: Deck = {
  id: 'd', name: 'Burn', format: 'Standard', colors: ['R'],
  cards: [card('Ogre', 3, 'creature', 3), card('Goblin', 3, 'creature', 2), card('Mountain', 22, 'land', 0)],
  sideboard: [card('Raider', 2, 'creature', 3)],
}
const advice = (gs: MatchResult[]) => {
  const stats = deckCardStats(gs)
  const plan = deckStrategy(deck, { stats: stats.cards, games: stats.games })
  return { tips: cardTips(deck, stats, plan).map((t) => t.title), swaps: deckSwaps(deck, stats, plan), stats }
}
const cuts = (gs: MatchResult[]) => advice(gs).swaps.map((s) => s.cut)

describe('the cut rule', () => {
  // Without Ogre the deck wins half its games. Ogre is cast every time it is drawn (never stuck), in under half the games (no workhorse).
  const ogre = (w: number, l: number, without = 10) => [...games(w, l, ['Ogre']), ...games(without, without, [])]

  it('4 games drawn: no cut, however bad', () => {
    expect(cuts(ogre(0, 4))).toEqual([])
  })
  it('5 to 9 games drawn need a 15-point gap', () => {
    // 5 drawn, 2 won = 40%: 10 points under 50%.
    expect(cuts(ogre(2, 3))).toEqual([])
    // 9 drawn, 4 won = 44%: 6 under.
    expect(cuts(ogre(4, 5))).toEqual([])
    // 6 drawn, 2 won = 33%: 17 under.
    expect(cuts(ogre(2, 4))).toEqual(['Ogre'])
    // Exactly 15 points: 1 of 5 (20%) against 7 of 20 (35%). 0.2 - 0.35 is not exactly -0.15 in floating point.
    expect(cuts([...games(1, 4, ['Ogre']), ...games(7, 13, [])])).toEqual(['Ogre'])
    // 14 points: 9 drawn, 3 won (33.3%) against 9 of 19 (47.4%).
    expect(cuts([...games(3, 6, ['Ogre']), ...games(9, 10, [])])).toEqual([])
  })
  it('says how few games it rests on when under 10', () => {
    const a = advice(ogre(2, 4))
    expect(a.swaps[0].why).toBe('33% win rate when drawn over 6 games, against 46% for the deck. Only 6 games so far.')
    // The tip needs a second rated card to compare with (the live app's rule).
    const both = deckCardStats([...ogre(2, 4), ...games(3, 2, ['Goblin'])])
    const tip = cardTips(deck, both, deckStrategy(deck)).find((t) => t.title === 'Consider cutting Ogre')!
    expect(tip.body).toContain('Only 6 games so far.')
  })
  it('from 10 games drawn an 8-point gap is enough: 7 points is not, 8 exactly is', () => {
    expect(cuts(ogre(4, 6))).toEqual(['Ogre'])
    // 100 drawn against 50% of 200: 43 won is 7 under; 42 won is exactly 8 under (0.42 - 0.5 is not exactly -0.08).
    expect(cuts(ogre(43, 57, 100))).toEqual([])
    expect(cuts(ogre(42, 58, 100))).toEqual(['Ogre'])
    expect(advice(ogre(4, 6)).swaps[0].why).not.toContain('so far')
  })
  it('no impact, and so no cut, when the card was missing from fewer than 3 of the games it could have been in', () => {
    expect(MIN_NOT_DRAWN).toBe(3)
    const impact = (missing: number) => deckCardStats([...games(0, 12, ['Ogre']), ...games(missing, 0, [])]).cards.find((c) => c.card === 'Ogre')!.impact
    expect(impact(2)).toBeNull()
    expect(impact(3)).toBe(-1)
  })
})

describe('stuck in hand', () => {
  const stuck = (k: number, total: number) => [...games(0, k, ['Ogre'], { cast: [] }), ...games(total - k, 0, [])]
  const titles = (gs: MatchResult[]) => advice(gs).tips.filter((t) => t.includes('stuck'))
  it('2 games is not stuck; 3 is', () => {
    expect(titles(stuck(2, 6))).toEqual([])
    expect(titles(stuck(3, 6))).toEqual(['Ogre gets stuck in hand'])
  })
  it('3 games in 16 (19%) is not; 3 in 15 (20% exactly) is', () => {
    expect(titles(stuck(3, 16))).toEqual([])
    expect(titles(stuck(3, 15))).toEqual(['Ogre gets stuck in hand'])
  })
  it('games saved before casts were kept say nothing about stuck cards, and are not in the count', () => {
    const old = games(0, 6, ['Ogre']).map((x) => ({ ...x, cast: undefined, opening: undefined }))
    const s = deckCardStats([...old, ...stuck(3, 6)])
    expect(s).toMatchObject({ games: 12, castKnown: 6, openingKnown: 6 })
    expect(s.cards.find((c) => c.card === 'Ogre')).toMatchObject({ drawn: 9, stuck: 3 })
    const plan = deckStrategy(deck)
    expect(cardTips(deck, s, plan).find((t) => t.title.includes('stuck'))!.body).toContain('Never cast in 3 of the 6 games with casts recorded.')
    expect(titles(old)).toEqual([])
  })
  it('a card cast in half the games with casts recorded is a workhorse, counted over those games only', () => {
    const old = games(3, 3, []).map((x) => ({ ...x, cast: undefined }))
    const s = deckCardStats([...old, ...games(2, 1, ['Goblin']), ...games(1, 2, [])])
    const plan = deckStrategy({ ...deck, cards: deck.cards.map((c) => ({ ...c, count: 2 })) }, { stats: s.cards, games: s.castKnown })
    expect(plan.keys.get('Goblin')).toMatchObject({ role: 'workhorse', why: 'you cast it in 3 of 6 games' })
  })
})

describe('games a card could not be in', () => {
  const A: DeckSnapshot = { main: [['Ogre', 3], ['Mountain', 22]], side: [['Raider', 2]] }
  const B: DeckSnapshot = { main: [['Ogre', 3], ['Goblin', 3], ['Mountain', 22]], side: [['Raider', 2]] }
  let m = 0
  const match = (list: DeckSnapshot, won: boolean, drawn: string[]) => g(won, drawn, { matchId: `m${m++}`, gameNo: 1, list })

  it('games played before the card was in the list do not count as "not drawn"', () => {
    const gs = [...[true, true, true, true].map((w) => match(A, w, ['Ogre'])), ...[false, false, false].map((w) => match(B, w, ['Goblin'])), match(B, true, ['Ogre']), match(B, false, ['Ogre'])]
    const goblin = deckCardStats(gs, String).cards.find((c) => c.card === 'Goblin')!
    // 5 games with Goblin in the list: drawn in 3, not drawn in 2. The 4 earlier wins are not held against it.
    expect(goblin).toMatchObject({ available: 5, drawn: 3, notDrawn: 2, winRateNotDrawn: 0.5 })
  })

  it('a sideboard card counts only in the post-board games it was brought in for (or drawn in)', () => {
    const g1 = match(A, true, ['Ogre'])
    const g2 = g(false, ['Raider'], { matchId: g1.matchId, gameNo: 2, postBoard: true, sideboard: { in: ['Raider'], out: ['Ogre'] } })
    const g3 = g(true, ['Ogre'], { matchId: g1.matchId, gameNo: 3, postBoard: true, sideboard: { in: ['Raider'], out: ['Ogre'] } })
    const other = match(A, true, ['Ogre'])
    const raider = deckCardStats([g1, g2, g3, other], String).cards.find((c) => c.card === 'Raider')!
    expect(raider).toMatchObject({ available: 2, drawn: 1, notDrawn: 1, winRateNotDrawn: 1 })
  })

  it('without any list (older saves, demo games) every game counts, as before', () => {
    const s = deckCardStats([g(true, ['Ogre']), g(false, [])])
    expect(s.cards[0]).toMatchObject({ available: 2, notDrawn: 1 })
  })
})

describe('draws and the Why panel', () => {
  it('a drawn game is neither a win nor a loss: it is left out of the rates', () => {
    const s = deckCardStats([g(true, ['Ogre']), g(false, ['Ogre'], { draw: true }), g(false, [])])
    expect(s.games).toBe(2)
    expect(s.cards[0]).toMatchObject({ drawn: 1, winRateDrawn: 1 })
  })

  it('the card against a deck type: a percentage only from 4 games with it drawn, the count below that', () => {
    const vs = (won: boolean, colors: MatchResult['opponentColors']) => g(won, ['Ogre'], { opponentColors: colors })
    const i = swapInsight(deck, [vs(true, ['U']), vs(false, ['U']), vs(false, ['U']), vs(true, ['G']), vs(true, ['G']), vs(false, ['G']), vs(false, ['G'])], 'Ogre')
    expect(i.matchups.map((x) => x.text)).toEqual([
      'vs Mono-Green: 50% with it drawn (4 games), 50% for the deck (4 games)',
      'vs Mono-Blue: won 1 of 3 with it drawn; the deck won 1 of 3',
    ])
  })
})
