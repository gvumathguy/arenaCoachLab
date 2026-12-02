import { describe, expect, it } from 'vitest'
import type { MatchResult } from './models'
import { deckSummary, gameFormat, recent, record, winRate } from './stats'

const m = (id: string, won: boolean, playedAt: string): MatchResult => ({
  id, deckId: 'd1', playedAt, won, opponentColors: ['R'], onPlay: true, turns: 7,
})
const four = [
  m('a', true, '2026-11-01T10:00:00Z'),
  m('b', true, '2026-11-03T10:00:00Z'),
  m('c', false, '2026-11-02T10:00:00Z'),
  m('d', true, '2026-11-04T10:00:00Z'),
]

describe('stats', () => {
  it('winRate is null for no matches', () => expect(winRate([])).toBeNull())
  it('winRate of 3W/1L is 0.75', () => expect(winRate(four)).toBe(0.75))
  it('record counts wins and losses', () => expect(record(four)).toEqual({ wins: 3, losses: 1 }))
  it('recent returns newest first and caps at n', () => {
    expect(recent(four, 2).map((x) => x.id)).toEqual(['d', 'b'])
  })
  it('deckSummary reports lastPlayed', () => {
    const s = deckSummary({ id: 'd1', name: 'X', format: 'Standard', colors: ['R'], cards: [] }, four)
    expect(s.lastPlayed).toBe('2026-11-04T10:00:00Z')
    expect(s.winRate).toBe(0.75)
    expect(deckSummary({ id: 'd2', name: 'Y', format: 'Standard', colors: [], cards: [] }, []).lastPlayed).toBeNull()
  })
  it('records count matches, as Arena does: a Bo3 won 2–1 is one win', () => {
    const g = (id: string, matchId: string, won: boolean): MatchResult => ({ id, matchId, deckId: 'd1', playedAt: `2026-11-01T10:0${id.length}:00Z`, won, opponentColors: [], onPlay: true, turns: 7, bo: 'Bo3' })
    const games = [g('a', 'm1', true), g('aa', 'm1', false), g('aaa', 'm1', true), g('b', 'm2', false), g('bb', 'm2', false)]
    expect(record(games)).toEqual({ wins: 1, losses: 1 })
    expect(winRate(games)).toBe(0.5)
  })
  it('a game counts in the format it was played in, else its deck’s', () => {
    const deck = () => ({ format: 'Standard' as const })
    expect(gameFormat({ deckId: 'd1', format: 'Pioneer' }, deck)).toBe('Pioneer')
    expect(gameFormat({ deckId: 'd1' }, deck)).toBe('Standard')
  })
})
