import { describe, expect, it } from 'vitest'
import { InMemoryCardService } from '../services/cardService'
import { importParsed } from './toLab'
import type { ArenaMatch, ParsedLog } from './types'

const match = (matchId: string, eventId: string): ArenaMatch => ({ matchId, outcome: 'win', deckId: 'deck-w', eventId, gameWins: 1, gameLosses: 0, endedAt: '2026-12-01T23:41:54Z' })

describe('importParsed', () => {
  it('each game keeps the format it was played in: a Standard deck in a Pioneer queue counts under Pioneer', () => {
    const log = {
      decks: { 'deck-w': { id: 'deck-w', name: 'whites', format: 'Standard', mainboard: [], sideboard: [], arenaProvided: false } },
      matches: [match('m1', 'Explorer_Ladder'), match('m2', 'Ladder')],
      linesRead: 1,
      detailedLogsEnabled: true,
    } as unknown as ParsedLog
    const r = importParsed(log, new InMemoryCardService([]))
    expect(r.decks[0].format).toBe('Standard')
    expect(r.matches.map((m) => [m.id, m.format])).toEqual([['m1', 'Pioneer'], ['m2', 'Standard']])
  })
})
