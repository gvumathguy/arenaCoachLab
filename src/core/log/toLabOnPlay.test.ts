import { describe, expect, it } from 'vitest'
import { InMemoryCardService } from '../services/cardService'
import { importParsed } from './toLab'
import type { ParsedLog } from './types'

const log = (onPlay?: boolean): ParsedLog => ({
  decks: { d1: { id: 'd1', name: 'Deck', mainboard: [{ grpId: 1, count: 60 }], sideboard: [], arenaProvided: false } },
  matches: [{ matchId: 'm1', outcome: 'win', deckId: 'd1', gameWins: 1, gameLosses: 0, endedAt: '2026-12-01T09:00:00.000Z', ...(onPlay == null ? {} : { onPlay }) }],
  linesRead: 1,
  detailedLogsEnabled: true,
  deletedDeckIds: [],
})

describe('play or draw from the log', () => {
  it('is left unset when the log does not say who went first (not written down as "on the draw")', () => {
    const [m] = importParsed(log(), new InMemoryCardService()).matches
    expect('onPlay' in m).toBe(false)
  })

  it('is kept when the log says', () => {
    expect(importParsed(log(false), new InMemoryCardService()).matches[0].onPlay).toBe(false)
    expect(importParsed(log(true), new InMemoryCardService()).matches[0].onPlay).toBe(true)
  })
})
