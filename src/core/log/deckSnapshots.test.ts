import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { InMemoryCardService } from '../services/cardService'
import { parseLog } from './mtgaLogParser'
import { importParsed } from './toLab'
import { LAND, SIDE, SPELL, auth, completed, connect, expand, game, gameRes, matchRes, playing, setDeck } from './fixtures/logBuilders'

const CARDS = new InMemoryCardService([
  { grpId: LAND, name: 'Forest', colors: [], typeLine: 'Basic Land — Forest' },
  { grpId: SPELL, name: 'Grizzly Bears', colors: ['G'], typeLine: 'Creature — Bear', manaValue: 2 },
  { grpId: SIDE, name: 'Naturalize', colors: ['G'], typeLine: 'Instant', manaValue: 2 },
])

const MAIN: [number, number][] = [[LAND, 24], [SPELL, 36]]

function bo3Log() {
  const win = [gameRes(1)]
  return [
    auth,
    setDeck('Traditional_Ladder', 'd1', 'Standard', MAIN),
    playing('m1', 'Traditional_Ladder'),
    connect(expand(MAIN), [SIDE, SIDE, SIDE]),
    ...game({ matchId: 'm1', gameNumber: 1, bo3: true, end: { results: win } }),
    ...game({ matchId: 'm1', gameNumber: 2, bo3: true, end: { results: win } }),
    completed('m1', 'Traditional_Ladder', [gameRes(1), gameRes(1), matchRes(1)]),
  ].join('\n')
}

describe('what each game keeps for the deck page', () => {
  const games = importParsed(parseLog(bo3Log()), CARDS).matches

  it('game 1 of a match carries the list Arena started it with: main deck and sideboard, by card id and copies', () => {
    expect(games[0].list).toEqual({ main: [[LAND, 24], [SPELL, 36]], side: [[SIDE, 3]] })
  })

  it('later games of the match carry no list (sideboarding is not a deck change)', () => {
    expect(games[1].gameNo).toBe(2)
    expect(games[1].list).toBeUndefined()
  })

  it('keeps the nonland cards of the opening hand, once each', () => {
    // The builder deals 3 lands and 4 Grizzly Bears.
    expect(games[0].opening).toEqual(['Grizzly Bears'])
  })

  it('keeps every spell cast, in order, a recast counted again (the live app’s own test log)', () => {
    const parsed = parseLog(readFileSync(join(__dirname, 'fixtures', 'player_gre.log'), 'utf8'))
    const none = new InMemoryCardService([])
    // That log has the games but no deck: tie each match to one, as a full log would.
    const ids = [...new Set((parsed.games ?? []).map((g) => g.matchId))]
    const matches = ids.map((matchId) => ({ matchId, outcome: 'win' as const, deckId: 'd', gameWins: 1, gameLosses: 0 }))
    const decks = { d: { id: 'd', name: 'Deck', format: 'Standard', mainboard: [{ grpId: 1, count: 60 }], sideboard: [], arenaProvided: false } }
    const imported = importParsed({ ...parsed, decks, matches }, none).matches
    const withCasts = (parsed.games ?? []).filter((g) => g.cast.length)
    expect(withCasts.length).toBeGreaterThan(0)
    for (const g of withCasts) {
      const m = imported.find((x) => x.matchId === g.matchId && (x.gameNo ?? 1) === g.gameNumber)
      if (!m) continue
      expect(m.cast).toEqual(g.cast.map(([, id]) => `Card #${id}`))
    }
    expect(imported.some((m) => m.cast?.length)).toBe(true)
  })
})
