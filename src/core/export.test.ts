import { describe, expect, it } from 'vitest'
import { FIXTURE_DECKS } from './fixtures'
import type { MatchResult } from './models'
import { toCsv, toJson } from './export'

const g: MatchResult = { id: 'x', deckId: 'ember-rush', playedAt: '2026-11-20T10:00:00Z', won: true, opponentColors: ['R'], onPlay: true, turns: 8, bo: 'Bo3', gameNo: 2, minutes: 11.5, opponentArchetype: 'Red, "fast" decks' }

describe('export', () => {
  it('writes a CSV header and one row per game, quoting commas and quotes', () => {
    const csv = toCsv([g], FIXTURE_DECKS)
    const [head, row] = csv.trim().split('\n')
    expect(head).toBe('date,deck,format,bo,game,result,opponent,turns,minutes')
    expect(row).toBe('2026-11-20,Ember Rush,Standard,Bo3,2,win,"Red, ""fast"" decks",8,11.5')
  })
  it('writes JSON that parses back', () => {
    const parsed = JSON.parse(toJson([g], FIXTURE_DECKS))
    expect(parsed).toHaveLength(1)
    expect(parsed[0]).toMatchObject({ deck: 'Ember Rush', result: 'win', turns: 8 })
  })
})
