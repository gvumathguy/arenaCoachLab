import { describe, expect, it } from 'vitest'
import type { LadderSettings, MatchResult } from '../models'
import { arenaKey, indexLog, ladderFormatTakes, logMatchNote, logMatchProblem, logMatches } from './ladderLog'

const T0 = Date.parse('2026-11-01T00:00:00Z')
const H = 3_600_000
const iso = (ms: number) => new Date(ms).toISOString()

/** One game of your log. */
function game(over: Partial<MatchResult> & { id: string }): MatchResult {
  return {
    deckId: 'd1', playedAt: iso(T0 + 10 * H), won: true, opponentColors: [], turns: 8, matchId: over.id,
    bo: 'Bo1', opponentName: 'Rookwater#4411', eventId: 'DirectGame', format: 'Standard', eventName: 'Direct Challenge (Standard)', ...over,
  }
}
const bo3 = (matchId: string, results: boolean[], over: Partial<MatchResult> = {}) =>
  results.map((won, i) => game({ id: `${matchId}-g${i + 1}`, matchId, bo: 'Bo3', gameNo: (i + 1) as 1 | 2 | 3, won, playedAt: iso(T0 + 10 * H + i * 600_000), ...over }))

const ladder = (over: Partial<LadderSettings> = {}): LadderSettings => ({
  id: 'l', name: 'L', season: 'S1', description: '', format: 'Standard', phases: [], bestOf: 1, access: 'open', scoring: 'elo', maxPlayers: 32,
  startsAt: iso(T0), endsAt: iso(T0 + 28 * 24 * H), joinBy: null, status: 'active', locked: false, ownerId: 'o', ownerName: 'O', mods: [],
  minRank: null, maxPerOpponentWeek: 0, latePenaltyPct: 5, requireLog: false, ...over,
})

describe('log matches (ladder_log.dart)', () => {
  it('groups games into matches against one opponent, newest first, Direct Challenges only', () => {
    const games = [
      game({ id: 'a', playedAt: iso(T0 + 2 * H) }),
      ...bo3('b', [true, false, true]),
      game({ id: 'queue', eventId: 'Ladder', eventName: 'Ranked Standard' }),
      game({ id: 'other', opponentName: 'Someone#1' }),
    ]
    const found = logMatches(games, { opponentArenaName: 'rookwater' })
    expect(found.map((m) => m.matchId)).toEqual(['b', 'a'])
    expect(found[0]).toMatchObject({ opponent: 'Rookwater', wins: 2, losses: 1, won: true, score: '2-1', bestOf3: true })
    expect(logMatches(games, { opponentArenaName: 'Rookwater#4411', directOnly: false }).map((m) => m.matchId)).toContain('queue')
  })
  it('leaves out matches from before `since`', () => {
    const games = [game({ id: 'old', playedAt: iso(T0 - H) }), game({ id: 'new' })]
    expect(logMatches(games, { since: T0 }).map((m) => m.matchId)).toEqual(['new'])
  })
  it('a match still being played has no result; Arena\'s match result decides a conceded one', () => {
    const [mid] = logMatches(bo3('m', [true]))
    expect(mid.won).toBeNull()
    expect(mid.score).toBe('1-0')
    // Conceded at 1-1: Arena says you won the match, so the score is 2-1.
    const [conceded] = logMatches(bo3('c', [true, false], { matchOutcome: 'win' }))
    expect(conceded).toMatchObject({ won: true, score: '2-1' })
    const [lost] = logMatches(bo3('x', [false, false]))
    expect(lost).toMatchObject({ won: false, score: '2-0' })
  })
  it('indexLog finds a match by its Arena id and by opponent', () => {
    const idx = indexLog([game({ id: 'a' }), game({ id: 'q', eventId: 'Ladder' })])
    expect(idx.byId.get('q')?.direct).toBe(false)
    expect(idx.against('ROOKWATER#9').map((m) => m.matchId).sort()).toEqual(['a', 'q'])
    expect(arenaKey(' Rookwater#4411 ')).toBe('rookwater')
  })
})

describe('which log games fit a ladder', () => {
  it('formats: the ladder\'s own, with Explorer as Pioneer and the Brawls together where the log can\'t tell', () => {
    const [std] = logMatches([game({ id: 's' })])
    expect(ladderFormatTakes('Standard', std)).toBe(true)
    expect(ladderFormatTakes('Pioneer', std)).toBe(false)
    const [hist] = logMatches([game({ id: 'h', format: 'Historic', eventName: 'Direct Challenge (Historic)' })])
    expect(ladderFormatTakes('Historic', hist)).toBe(true)
    // A Direct Challenge's deck format doesn't say Timeless from Historic: both take it.
    expect(ladderFormatTakes('Timeless', hist)).toBe(true)
    const [timeless] = logMatches([game({ id: 't', format: 'Historic', eventName: 'Ranked Timeless', eventId: 'Timeless_Ladder' })], { directOnly: false })
    expect(ladderFormatTakes('Timeless', timeless)).toBe(true)
    expect(ladderFormatTakes('Historic', timeless)).toBe(false)
    const [brawl] = logMatches([game({ id: 'b', format: 'Brawl', eventName: 'Direct Challenge (Brawl)' })])
    expect(ladderFormatTakes('Brawl', brawl)).toBe(true)
    expect(ladderFormatTakes('Standard', brawl)).toBe(false)
  })
  it('logMatchProblem: unfinished, wrong best-of, wrong format, before the ladder', () => {
    const now = T0 + 20 * H
    expect(logMatchProblem(ladder(), logMatches([game({ id: 'ok' })])[0], now)).toBeNull()
    expect(logMatchProblem(ladder({ bestOf: 3 }), logMatches(bo3('m', [true]))[0], now)).toBe('unfinished')
    expect(logMatchProblem(ladder({ bestOf: 3 }), logMatches([game({ id: 'one' })])[0], now)).toBe('not a best-of-3 result')
    expect(logMatchProblem(ladder({ format: 'Pioneer' }), logMatches([game({ id: 'f' })])[0], now)).toBe('played in Standard; the ladder plays Pioneer then')
    expect(logMatchProblem(ladder(), logMatches([game({ id: 'old', playedAt: iso(T0 - H) })])[0], now)).toBe('played before the ladder was made')
  })
  it('the format wanted is the one the ladder played at the match\'s time', () => {
    const l = ladder({ phases: [{ format: 'Pioneer', from: iso(T0 + 5 * H) }] })
    const early = logMatches([game({ id: 'e', playedAt: iso(T0 + H) })])[0]
    const late = logMatches([game({ id: 'l', playedAt: iso(T0 + 6 * H) })])[0]
    expect(logMatchProblem(l, early, T0 + 20 * H)).toBeNull()
    expect(logMatchProblem(l, late, T0 + 20 * H)).toMatch(/the ladder plays Pioneer then/)
  })
})

describe('why a log match was not added (logMatchNote)', () => {
  const now = T0 + 20 * H
  const note = (l: LadderSettings, games: MatchResult[]) => logMatchNote(l, logMatches(games, { directOnly: false })[0], now, 'Rook')
  it('null when it can be added', () => {
    expect(note(ladder(), [game({ id: 'ok' })])).toBeNull()
  })
  it('each reason, in the live app\'s order and words', () => {
    expect(note(ladder({ bestOf: 3 }), bo3('m', [true]))).toMatchObject({ counts: false, label: 'Not finished: not added' })
    const queue = note(ladder(), [game({ id: 'q', eventId: 'Ladder' })])!
    expect(queue.label).toBe('Not a Direct Challenge: not added')
    expect(queue.why).toContain('even though you were paired with Rook')
    const bo = note(ladder({ bestOf: 3 }), [game({ id: 'one' })])!
    expect(bo.label).toBe('Not best of 3: not added')
    expect(bo.why).toContain('this match ended 1–0')
    expect(note(ladder({ format: 'Pioneer' }), [game({ id: 'f' })])!.label).toBe('Wrong format: not added')
    expect(note(ladder(), [game({ id: 'old', playedAt: iso(T0 - H) })])!.label).toBe('Before the ladder: not added')
    expect(note(ladder({ joinBy: iso(T0 + 12 * H) }), [game({ id: 'pre' })])!.label).toBe('Before the season: not added')
    expect(note(ladder({ endsAt: iso(T0 + 5 * H) }), [game({ id: 'post' })])!.label).toBe('After the season: not added')
  })
})
