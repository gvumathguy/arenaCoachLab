import { describe, expect, it } from 'vitest'
import type { MatchResult } from '../models'
import { gameLine, moments } from './matchReport'

const g = (p: Partial<MatchResult>): MatchResult => ({
  id: 'x', deckId: 'd', playedAt: '2026-11-01T00:00:00Z', won: false, opponentColors: [], onPlay: true, turns: 3,
  timeline: { life: [[20, 20], [20, 20], [20, 20]], board: [[0, 0], [0, 0], [0, 0]], hand: [[7, 7], [6, 7], [5, 7]] },
  ...p,
})

describe('match report', () => {
  it('a drawn game ends as a draw, not "They won the game"', () => {
    const end = moments(g({ draw: true })).at(-1)!
    expect(end.text).toBe('The game was a draw')
    expect(gameLine(g({ draw: true }))).toMatch(/^Drew on the play/)
  })

  it('a lost game still says they won it', () => {
    expect(moments(g({})).at(-1)!.text).toBe('They won the game')
  })

  it('a mulligan to four or fewer is named', () => {
    expect(gameLine(g({ won: true, keptCards: 4 }))).toContain('after a mulligan to 4')
  })
})
