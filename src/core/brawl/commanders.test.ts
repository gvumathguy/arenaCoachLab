import { describe, expect, it } from 'vitest'
import { FIXTURE_COMMANDERS, FIXTURE_DECKS, FIXTURE_MATCHES } from '../fixtures'
import { realPlayerLog } from '../log/fixtures/realPlayer'
import type { Deck, MatchResult } from '../models'
import { record } from '../stats'
import { brawlDecks, buildCommanders, deckSize, gameVariant, gamesOfCommander, variantsPlayed } from './commanders'

const data = realPlayerLog().imported()
const deckOf = (id: string) => data.decks.find((d) => d.id === id)
const commanders = buildCommanders(data.decks, data.matches)

describe('Brawl commanders from the player’s own decks and games', () => {
  it('one per commander card, most played first, in the commander’s colors', () => {
    expect(commanders.map((c) => [c.name, c.deckId, c.colors.join('')])).toEqual([
      ['Atraxa, Grand Unifier', 'brawl-atraxa', 'WUBG'],
      ['Kellan, the Kid', 'brawl-kellan', 'WUG'],
    ])
    expect(commanders[0].id).toBe('cmd-atraxa-grand-unifier')
  })
  it('a commander’s games are its decks’ games', () => {
    expect(record(gamesOfCommander(commanders[0], data.matches))).toEqual({ wins: 3, losses: 1, draws: 0 })
    expect(record(gamesOfCommander(commanders[1], data.matches))).toEqual({ wins: 1, losses: 1, draws: 0 })
  })
  it('two decks with the same commander are one commander; its deck is the one played most', () => {
    const twin: Deck = { ...deckOf('brawl-atraxa')!, id: 'brawl-atraxa-2', name: 'Atraxa again' }
    const extra: MatchResult = { id: 'x1', deckId: twin.id, playedAt: '2026-11-20T10:00:00Z', won: true, opponentColors: [], turns: 6, format: 'Brawl', eventId: 'Play_Brawl_Historic' }
    const cs = buildCommanders([...data.decks, twin], [...data.matches, extra])
    expect(cs).toHaveLength(2)
    expect(cs[0]).toMatchObject({ name: 'Atraxa, Grand Unifier', deckId: 'brawl-atraxa', deckIds: ['brawl-atraxa', 'brawl-atraxa-2'] })
    expect(gamesOfCommander(cs[0], [...data.matches, extra])).toHaveLength(5)
  })
  it('a deck that isn’t Brawl, or has no commander card, makes no commander', () => {
    expect(buildCommanders(data.decks.filter((d) => d.format !== 'Brawl'), data.matches)).toEqual([])
    const bare: Deck = { id: 'bare', name: 'Old Brawl deck', format: 'Brawl', colors: ['G'], cards: [] }
    expect(buildCommanders([bare], [])).toEqual([])
    expect(brawlDecks([bare, ...data.decks], data.matches).map((d) => d.id)).toEqual(['bare', 'brawl-atraxa', 'brawl-kellan'])
  })
  it('a deck with no commander card goes by the commander its games name (an old-app import)', () => {
    const bare: Deck = { id: 'bare', name: 'Old Brawl deck', format: 'Brawl', colors: ['U', 'R'], cards: [] }
    const g = (id: string, commander?: string): MatchResult => ({ id, deckId: 'bare', playedAt: '2026-11-20T10:00:00Z', won: true, opponentColors: [], turns: 6, format: 'Brawl', commander })
    const cs = buildCommanders([bare], [g('1', 'Niv-Mizzet, Parun'), g('2', 'Niv-Mizzet, Parun'), g('3')])
    expect(cs).toEqual([{ id: 'cmd-niv-mizzet-parun', name: 'Niv-Mizzet, Parun', colors: ['U', 'R'], deckId: 'bare', deckIds: ['bare'] }])
  })
  it('demo commanders keep their one deck’s games', () => {
    for (const c of FIXTURE_COMMANDERS) expect(gamesOfCommander(c, FIXTURE_MATCHES)).toEqual(FIXTURE_MATCHES.filter((m) => m.deckId === c.deckId))
  })
})

describe('Brawl variants of real games', () => {
  const variant = (id: string) => {
    const g = data.matches.find((m) => m.id === id)!
    return gameVariant(g, deckOf(g.deckId))
  }
  it('the importer keeps each game’s variant', () => {
    expect(variant('ba-1')).toBe('Historic Brawl')
    expect(variant('bc-1')).toBe('Competitive Brawl')
    expect(variant('bk-1')).toBe('Standard Brawl')
    expect(data.matches.find((m) => m.id === 'ba-1')?.brawlVariant).toBe('Historic Brawl')
    expect(data.matches.find((m) => m.id === 's-1')?.brawlVariant).toBeUndefined()
  })
  it('a game saved without one falls back to its event and deck size', () => {
    const g = { ...data.matches.find((m) => m.id === 'ba-1')!, brawlVariant: undefined, eventId: 'Play_Brawl' }
    expect(gameVariant(g, deckOf('brawl-atraxa'))).toBe('Historic Brawl')
    expect(gameVariant(g, deckOf('brawl-kellan'))).toBe('Standard Brawl')
  })
  it('lists the variants played, in order', () => {
    const brawl = data.matches.filter((m) => m.format === 'Brawl')
    expect(variantsPlayed(brawl, deckOf)).toEqual(['Standard Brawl', 'Historic Brawl', 'Competitive Brawl'])
    expect(deckSize(deckOf('brawl-atraxa')!)).toBe(100)
    expect(deckSize(deckOf('brawl-kellan')!)).toBe(60)
  })
  it('demo Brawl decks (100 cards) read as Historic Brawl', () => {
    const d = FIXTURE_DECKS.find((x) => x.format === 'Brawl')!
    expect(gameVariant(FIXTURE_MATCHES.find((m) => m.deckId === d.id)!, d)).toBe('Historic Brawl')
  })
})
