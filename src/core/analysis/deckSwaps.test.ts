import { describe, expect, it } from 'vitest'
import type { CardEntry, Deck, MatchResult } from '../models'
import { deckCardStats } from './deckCards'
import { deckStrategy } from './deckStrategy'
import { cardTips, deckSwaps, dismissedSwaps, pickIdea, swapInsight, swapKey, visibleSwaps } from './deckSwaps'

const card = (name: string, count: number, type: CardEntry['type'], manaValue: number, x: Partial<CardEntry> = {}): CardEntry => ({ name, count, colors: ['R'], type, manaValue, ...x })
let n = 0
const g = (won: boolean, drawn: string[], cast: string[] = drawn, deckId = 'd'): MatchResult => ({ id: `g${n++}`, deckId, playedAt: '2026-12-01T00:00:00Z', won, opponentColors: [], turns: 6, drawn, opening: [], cast })

const deck: Deck = {
  id: 'd', name: 'Burn', format: 'Standard', colors: ['R'],
  cards: [card('Goblin', 3, 'creature', 2), card('Ogre', 3, 'creature', 3), card('Dragon', 2, 'creature', 6), card('Shock', 4, 'spell', 1, { kind: 'instant' }), card('Mountain', 22, 'land', 0)],
  sideboard: [card('Raider', 2, 'creature', 3), card('Smelt', 2, 'spell', 1, { kind: 'instant' }), card('Giant', 1, 'creature', 5)],
}
// Ogre: drawn in 6 games, won 1 (17%), cast in 4; not drawn in 4, won 4. Goblin: drawn in 5, won 4.
const games = [
  g(true, ['Ogre', 'Goblin']), g(false, ['Ogre']), g(false, ['Ogre']), g(false, ['Ogre']), g(false, ['Ogre'], []), g(false, ['Ogre', 'Goblin'], ['Goblin']),
  g(true, ['Goblin']), g(true, ['Goblin']), g(true, ['Goblin']), g(true, []),
]
const plan = () => deckStrategy(deck, { stats: deckCardStats(games).cards, games: games.length })

describe('cardTips', () => {
  it('names the card to keep and the one to consider cutting, in the player’s numbers', () => {
    const tips = cardTips(deck, deckCardStats(games), plan())
    expect(tips.map((t) => t.title)).toEqual(['Keep Goblin', 'Consider cutting Ogre'])
    expect(tips[1]).toMatchObject({ tone: 'fix', card: 'Ogre' })
    expect(tips[1].body).toContain("You win 17% of the 6 games you draw it and 100% of the 4 you don't.")
    expect(tips[1].body).toContain("It isn't one of the key pieces of your Mono-red midrange plan.")
  })

  it('a card marked Keep is backed up, never cut', () => {
    const kept = deckStrategy(deck, { stats: deckCardStats(games).cards, games: games.length, keep: ['Ogre'] })
    const tips = cardTips(deck, deckCardStats(games), kept)
    expect(tips.map((t) => t.title)).toEqual(['Keep Goblin', 'Back up Ogre'])
    expect(tips[1].card).toBeUndefined()
    expect(tips[1].body).toContain('You marked it Keep, so it stays')
  })

  it('says nothing from fewer than 5 games with card detail', () => {
    expect(cardTips(deck, deckCardStats(games.slice(0, 4)), plan())).toEqual([])
    expect(deckSwaps(deck, deckCardStats(games.slice(0, 4)), plan())).toEqual([])
  })

  it('a card drawn and never cast in 3+ games and a fifth of them gets stuck', () => {
    const stuck = [g(true, ['Dragon'], []), g(false, ['Dragon'], []), g(false, ['Dragon'], []), g(true, []), g(true, [])]
    const p = deckStrategy({ ...deck, cards: deck.cards.map((c) => (c.name === 'Dragon' ? { ...c, count: 1 } : c)) })
    expect(p.isKey('Dragon')).toBe(false)
    const tip = cardTips(deck, deckCardStats(stuck), p).find((t) => t.title === 'Dragon gets stuck in hand')!
    expect(tip.body).toContain('Never cast in 3 of the 5 games with casts recorded. Trim it or lower the curve.')
    expect(tip.card).toBe('Dragon')
  })
})

describe('deckSwaps', () => {
  it('cuts the card the deck does worse with, and offers same-type cards near its cost from the sideboard', () => {
    const [swap] = deckSwaps(deck, deckCardStats(games), plan())
    expect(swap).toMatchObject({ cut: 'Ogre', slot: '3-drop creature', reason: 'weak', why: '17% win rate when drawn over 6 games, against 50% for the deck. Only 6 games so far.' })
    // Raider (3) fits; Giant (5) is two away; Smelt is an instant.
    expect(swap.ideas.map((i) => i.name)).toEqual(['Raider'])
    expect(swap.ideas[0]).toMatchObject({ source: 'sideboard', why: 'Fills the same 3-drop creature slot, in your colors. Already in your sideboard.' })
  })

  it('offers cards from the player’s other decks of the same format, with their own win rate there, best first', () => {
    const other: Deck = { id: 'o', name: 'Goblins', format: 'Standard', colors: ['R'], cards: [card('Chieftain', 4, 'creature', 3), card('Piker', 4, 'creature', 2), card('Sea Drake', 2, 'creature', 3, { colors: ['U'] }), card('Goblin', 4, 'creature', 2)] }
    const pioneer: Deck = { ...other, id: 'p', name: 'Old Goblins', format: 'Pioneer', cards: [card('Banned Guy', 4, 'creature', 3)] }
    const og = [g(true, ['Chieftain'], [], 'o'), g(true, ['Chieftain'], [], 'o'), g(true, ['Chieftain'], [], 'o'), g(false, ['Chieftain', 'Piker'], [], 'o')]
    const [swap] = deckSwaps(deck, deckCardStats(games), plan(), [{ deck: other, stats: deckCardStats(og) }, { deck: pioneer, stats: deckCardStats([]) }])
    // Not Sea Drake (off color), Goblin (already in the deck) or a Pioneer deck's card.
    expect(swap.ideas.map((i) => i.name)).toEqual(['Chieftain', 'Raider', 'Piker'])
    expect(swap.ideas[0]).toMatchObject({ source: 'deck', from: 'Goblins', drawn: 4, winRateDrawn: 0.75 })
    expect(swap.ideas[0].why).toBe('Fills the same 3-drop creature slot, in your colors. You play it in Goblins: 75% when drawn over 4 games there.')
    expect(swap.ideas[2].why).toContain('(fewer than 4 games with it drawn, so no win rate yet)')
  })

  it('Limited: only the deck’s own sideboard (the rest of the pool)', () => {
    const limited: Deck = { ...deck, format: 'Limited' }
    const other: Deck = { id: 'o', name: 'Other draft', format: 'Limited', colors: ['R'], cards: [card('Chieftain', 1, 'creature', 3)] }
    expect(deckSwaps(limited, deckCardStats(games), plan(), [{ deck: other, stats: deckCardStats([]) }])[0].ideas.map((i) => i.name)).toEqual(['Raider'])
  })

  it('never cuts a land or a key card', () => {
    const kept = deckStrategy(deck, { keep: ['Ogre'] })
    expect(deckSwaps(deck, deckCardStats(games), kept)).toEqual([])
  })
})

describe('swap choices', () => {
  const idea = (name: string) => ({ name, source: 'sideboard' as const, drawn: 0, winRateDrawn: null, why: '' })
  const all = [
    { cut: 'A', why: '', slot: '', reason: 'weak' as const, ideas: [idea('X'), idea('Y')] },
    { cut: 'B', why: '', slot: '', reason: 'weak' as const, ideas: [] },
  ]
  it('shows each cut with its first idea; a cut with no idea still shows', () => {
    expect(visibleSwaps(all, new Set()).map((s) => [s.cut, s.add?.name])).toEqual([['A', 'X'], ['B', undefined]])
  })
  it('"Try another card" moves to the next idea; with none left the swap goes', () => {
    expect(visibleSwaps(all, new Set([swapKey('A', 'X')]))[0].add?.name).toBe('Y')
    expect(visibleSwaps(all, new Set([swapKey('A', 'X'), swapKey('A', 'Y')])).map((s) => s.cut)).toEqual(['B'])
  })
  it('"Keep" removes the whole suggestion, and dismissed ones are listed to restore', () => {
    const d = new Set([swapKey('A'), swapKey('A', 'X')])
    expect(visibleSwaps(all, d).map((s) => s.cut)).toEqual(['B'])
    expect(dismissedSwaps(all, d)).toEqual([{ cut: 'A', add: 'X' }, { cut: 'A' }])
  })
  it('"Use this" makes a later idea the one shown', () => {
    expect(visibleSwaps(all, pickIdea(all[0], 'Y', new Set()))[0].add?.name).toBe('Y')
  })
})

describe('swapInsight', () => {
  const vs = (won: boolean, colors: MatchResult['opponentColors'], x: Partial<MatchResult> = {}): MatchResult => ({ ...g(won, ['Ogre']), opponentColors: colors, ...x })
  it('the card against each deck type it met twice or more, beside the deck’s own results there', () => {
    const gs = [vs(true, ['U']), vs(false, ['U']), { ...vs(true, ['U']), drawn: [] }, vs(false, ['G']), { ...vs(true, []), drawn: ['Ogre'] }]
    expect(swapInsight(deck, gs, 'Ogre').matchups).toMatchObject([{ label: 'Mono-Blue', games: 2, wins: 1, deckGames: 3, deckWins: 2 }])
  })
  it('notes the curve spot, play or draw (4+ games each side) and openers (3+)', () => {
    const play = [true, true, true, false].map((w, i) => vs(w, ['U'], { onPlay: true, ...(i < 3 ? { opening: ['Ogre'] } : {}) }))
    const draw = [false, false, false, false].map((w) => vs(w, ['U'], { onPlay: false }))
    expect(swapInsight(deck, [...play, ...draw], 'Ogre').notes).toEqual([
      'Curve: no other 3-mana spell in the list.',
      'Play or draw: 75% on the play (4 games), 0% on the draw (4).',
      "Openers: 100% when it's in the opening hand (3 games).",
    ])
    // One fewer on the draw, or in the opening hand: that line goes.
    expect(swapInsight(deck, [...play, ...draw.slice(1)], 'Ogre').notes).toHaveLength(2)
    expect(swapInsight(deck, [...play.slice(1), ...draw], 'Ogre').notes).toEqual(['Curve: no other 3-mana spell in the list.'])
  })
})
