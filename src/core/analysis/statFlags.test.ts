import { describe, expect, it } from 'vitest'
import { FIXTURE_MATCHES } from '../fixtures'
import type { MatchResult } from '../models'
import { overallFlags, summaryFlags } from './statFlags'

let id = 0
const g = (p: Partial<MatchResult>): MatchResult => ({ id: `g${++id}`, deckId: 'd', playedAt: `2026-11-01T00:00:${String(id % 60).padStart(2, '0')}Z`, won: false, opponentColors: [], onPlay: true, turns: 8, ...p })
const many = (n: number, p: Partial<MatchResult>) => Array.from({ length: n }, () => g(p))

describe('overallFlags', () => {
  it('leaves the demo’s 51% over 331 matches unflagged', () => {
    const f = overallFlags(FIXTURE_MATCHES)
    expect(f.match.flag).toBeNull()
    expect(f.game.flag).toBeNull()
  })
  it('needs 50 decided matches', () => {
    expect(overallFlags([...many(40, { won: true }), ...many(9, {})]).match.flag).toBeNull()
    const f = overallFlags([...many(41, { won: true }), ...many(9, {})])
    // Both pass; only one standout in the group.
    expect([f.game.flag, f.match.flag].filter(Boolean)).toEqual(['standout'])
  })
})

describe('summaryFlags', () => {
  it('flags the lower side of a play/draw gap beyond luck, with 15 a side', () => {
    const games = [...many(20, { onPlay: true, won: true }), ...many(5, { onPlay: true }), ...many(6, { onPlay: false, won: true }), ...many(14, { onPlay: false })]
    expect(summaryFlags(games)).toMatchObject({ onDraw: { flag: 'weak' } })
    expect(summaryFlags(games).onPlay).toBeUndefined()
    // 14 on the draw: not enough.
    expect(summaryFlags(games.slice(0, 25 + 14)).onDraw).toBeUndefined()
  })
  it('flags a mulligan rate of 25%+ over 30 games', () => {
    const kept = (n: number, keptCards: number) => many(n, { keptCards })
    expect(summaryFlags([...kept(8, 6), ...kept(22, 7)]).mulligan?.flag).toBe('weak')
    expect(summaryFlags([...kept(7, 6), ...kept(22, 7)]).mulligan).toBeUndefined()
  })
  it('flags nothing in the demo’s Summary but what passes', () => {
    const f = summaryFlags(FIXTURE_MATCHES)
    expect(f.mulligan).toBeUndefined() // 17%
    expect(f.onPlay).toBeUndefined()
    expect(f.onDraw).toBeUndefined() // 53% vs 51%
    expect(Object.values(f).filter(Boolean).length).toBeLessThanOrEqual(1)
  })
})
