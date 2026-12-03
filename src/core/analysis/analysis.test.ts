import { describe, expect, it } from 'vitest'
import { NOW } from '../clock'
import { FIXTURE_DECKS, FIXTURE_MATCHES } from '../fixtures'
import type { MatchResult } from '../models'
import { applyFilter, DEFAULT_FILTER, filterFromQuery, filterToQuery } from './filters'
import { summary } from './summary'
import { lastTally } from './util'
import { matchups } from './matchups'
import { hands } from './hands'
import { bestCard, cardStats, MIN_DRAWS, MIN_DRAWS_PICK, troubleCard } from './cards'
import { monthly, rolling } from './trends'
import { deckHealth, nextSteps } from './advice'

let n = 0
const g = (p: Partial<MatchResult>): MatchResult => ({
  id: `t${n++}`, deckId: 'ember-rush', playedAt: '2026-11-20T10:00:00Z', won: true, opponentColors: ['R'], onPlay: true, turns: 8,
  bo: 'Bo1', gameNo: 1, postBoard: false, keptCards: 7, landsInOpener: 3, minutes: 10, opponentArchetype: 'Mono-Red Aggro', drawn: [], mana: 'normal', ...p,
})

describe('summary', () => {
  it('is empty-safe', () => {
    const s = summary([])
    expect(s.games).toBe(0)
    expect(s.gameWinRate).toBeNull()
    expect(s.matchWinRate).toBeNull()
    expect(s.avgTurns).toBeNull()
    expect(s.streak).toBeNull()
    expect(s.last10).toEqual([])
  })
  it('computes rates from a small sample', () => {
    const games = [
      g({ won: true, onPlay: true }),
      g({ won: false, onPlay: false, keptCards: 6 }),
      g({ id: 'b1', matchId: 'M', bo: 'Bo3', gameNo: 1, won: false, onPlay: true, playedAt: '2026-11-21T10:00:00Z' }),
      g({ id: 'b2', matchId: 'M', bo: 'Bo3', gameNo: 2, postBoard: true, won: true, onPlay: false, playedAt: '2026-11-21T10:15:00Z' }),
      g({ id: 'b3', matchId: 'M', bo: 'Bo3', gameNo: 3, postBoard: true, won: true, onPlay: true, playedAt: '2026-11-21T10:30:00Z' }),
    ]
    const s = summary(games)
    expect(s.games).toBe(5)
    expect(s.matches).toBe(3)
    expect(s.gameWinRate).toBeCloseTo(3 / 5)
    expect(s.matchWinRate).toBeCloseTo(2 / 3) // the Bo3 2–1 is one match win
    expect(s.onPlay).toBeCloseTo(2 / 3)
    expect(s.onDraw).toBeCloseTo(1 / 2)
    expect(s.postBoard).toBeCloseTo(1)
    expect(s.game1).toBeCloseTo(0) // only the Bo3's game 1 counts
    expect(s.mulliganRate).toBeCloseTo(1 / 5)
    // Matches, as the live app counts: the Bo3 won 2–1 is one win, after a lost match.
    expect(s.streak).toEqual({ kind: 'W', n: 1 })
  })
  it('the streak counts matches, not games', () => {
    const day = (d: number, h = 10) => `2026-11-${10 + d}T${h}:00:00Z`
    const bo3 = (id: string, d: number, results: boolean[]) =>
      results.map((won, i) => g({ id: `${id}${i}`, matchId: id, bo: 'Bo3', gameNo: (i + 1) as 1 | 2 | 3, won, playedAt: day(d, 10 + i) }))
    // Lost a Bo1, then won two Bo3s 2–1 (each ending W after an L): two match wins in a row.
    const s = summary([g({ won: false, playedAt: day(0) }), ...bo3('A', 1, [false, true, true]), ...bo3('B', 2, [true, false, true])])
    expect(s.streak).toEqual({ kind: 'W', n: 2 })
    // A Bo3 lost 1–2 whose last game... was a loss after a win: one match loss, not a game count.
    expect(summary([...bo3('A', 1, [true, true]), ...bo3('B', 2, [true, false, false])]).streak).toEqual({ kind: 'L', n: 1 })
    // Arena's match result decides when a game is missing from the log.
    expect(summary([g({ won: true, playedAt: day(0) }), g({ id: 'x', matchId: 'X', bo: 'Bo3', won: false, matchOutcome: 'win', playedAt: day(1) })]).streak).toEqual({ kind: 'W', n: 2 })
    // A drawn match ends a streak.
    expect(summary([g({ won: true, playedAt: day(0) }), g({ won: false, draw: true, playedAt: day(1) })]).streak).toBeNull()
  })
})

describe('summary with draws and games without a kept hand', () => {
  const at = (i: number) => `2026-11-2${i}T10:00:00Z`
  it('a draw is a D in the last 10, not an L, and ends a streak', () => {
    const s = summary([g({ won: true, playedAt: at(1) }), g({ won: false, playedAt: at(2) }), g({ won: false, draw: true, playedAt: at(3) }), g({ won: false, playedAt: at(4) })])
    expect(s.last10).toEqual(['L', 'D', 'L', 'W'])
    expect(s.streak).toEqual({ kind: 'L', n: 1 })
    expect(lastTally(s.last10)).toBe('1–2–1')
    expect(lastTally(['W', 'L'])).toBe('1–1')
    expect(summary([g({ won: false, draw: true })]).streak).toBeNull()
  })
  it('the mulligan rate counts only games with a kept hand', () => {
    const s = summary([g({ keptCards: 6 }), g({ keptCards: 7 }), g({ keptCards: undefined, landsInOpener: undefined, turns: 0 })])
    expect(s.mulliganRate).toBeCloseTo(1 / 2)
  })
  it('a game with play/draw unknown stays out of both splits', () => {
    const s = summary([g({ onPlay: true, won: true }), g({ onPlay: undefined, won: false })])
    expect(s.onPlay).toBe(1)
    expect(s.onDraw).toBeNull()
  })
})

describe('filters', () => {
  it('keeps only the last 7 days', () => {
    const out = applyFilter(FIXTURE_MATCHES, { ...DEFAULT_FILTER, period: '7d' }, FIXTURE_DECKS)
    const cutoff = Date.parse(NOW) - 7 * 86_400_000
    expect(out.length).toBeGreaterThan(0)
    expect(out.every((m) => Date.parse(m.playedAt) >= cutoff)).toBe(true)
  })
  it('filters by format and Bo', () => {
    const lim = applyFilter(FIXTURE_MATCHES, { ...DEFAULT_FILTER, format: 'Limited' }, FIXTURE_DECKS)
    expect(lim.every((m) => FIXTURE_DECKS.find((d) => d.id === m.deckId)!.format === 'Limited')).toBe(true)
    const none = applyFilter(FIXTURE_MATCHES, { ...DEFAULT_FILTER, bo: 'Bo3', deckId: 'clockwork' }, FIXTURE_DECKS)
    expect(none).toEqual([])
  })
  it('every analysis accepts an empty filter result', () => {
    expect(() => [summary([]), matchups([]), hands([]), cardStats([]), monthly([]), rolling([]), nextSteps([], FIXTURE_DECKS), deckHealth([])]).not.toThrow()
    expect(JSON.stringify([summary([]), matchups([]), hands([]), monthly([]), rolling([])])).not.toMatch(/NaN|Infinity/)
  })
})

describe('matchups, hands, cards', () => {
  it('groups by opponent archetype, most played first', () => {
    const m = matchups(FIXTURE_MATCHES)
    expect(m.length).toBeGreaterThan(3)
    for (let i = 1; i < m.length; i++) expect(m[i - 1].games).toBeGreaterThanOrEqual(m[i].games)
    expect(m.reduce((s, x) => s + x.games, 0)).toBe(FIXTURE_MATCHES.length)
  })
  it('splits hands by lands and by cards kept', () => {
    const h = hands(FIXTURE_MATCHES)
    expect(h.byLands.reduce((s, x) => s + x.games, 0)).toBe(FIXTURE_MATCHES.length)
    expect(h.byKept.map((k) => k.kept)).toContain(7)
    expect(h.screwFlood.find((x) => x.kind === 'normal')!.share).toBeGreaterThan(0.5)
  })
  it('needs 20 games drawn before naming a best or trouble card', () => {
    const few = [g({ drawn: ['A'] }), g({ drawn: ['A'] })]
    expect(bestCard(few)).toBeNull()
    expect(troubleCard(few)).toBeNull()
    const nineteen = Array.from({ length: 19 }, () => g({ drawn: ['A'], won: true }))
    expect(bestCard(nineteen)).toBeNull()
    expect(bestCard([...nineteen, g({ drawn: ['A'], won: true })])?.card).toBe('A')
    expect(MIN_DRAWS_PICK).toBe(20)
    expect(MIN_DRAWS).toBe(5)
    // The demo: not a 100% over 5 draws, but the best card past the minimum.
    expect(bestCard(FIXTURE_MATCHES)).toMatchObject({ card: 'Opal Feast' })
    expect(troubleCard(FIXTURE_MATCHES)).toMatchObject({ card: 'Frost Rally' })
    const opal = cardStats(FIXTURE_MATCHES).find((c) => c.card === 'Opal Feast')!
    expect(opal.wins).toBe(Math.round(opal.winRateWhenDrawn! * opal.drawn))
    const ember = FIXTURE_MATCHES.filter((m) => m.deckId === 'ember-rush')
    expect(cardStats(ember).every((c) => c.drawn > 0)).toBe(true)
  })
})

describe('trends and advice', () => {
  it('covers September to November', () => {
    // Local months: the demo games run from September 1 to November 30 UTC, so a zone west of UTC starts in August and one east ends in December.
    const months = monthly(FIXTURE_MATCHES).map((x) => x.month)
    expect(months).toEqual([...months].sort())
    expect(months).toEqual(expect.arrayContaining(['2026-09', '2026-10', '2026-11']))
    expect(monthly(FIXTURE_MATCHES).reduce((n, m) => n + m.games, 0)).toBe(FIXTURE_MATCHES.length)
    const r = rolling(FIXTURE_MATCHES, 20)
    expect(r.length).toBe(FIXTURE_MATCHES.length - 19)
  })
  it('gives one to three next steps with words', () => {
    const steps = nextSteps(FIXTURE_MATCHES, FIXTURE_DECKS)
    expect(steps.length).toBeGreaterThanOrEqual(1)
    expect(steps.length).toBeLessThanOrEqual(3)
    for (const s of steps) { expect(s.title.length).toBeGreaterThan(5); expect(s.body.length).toBeGreaterThan(10) }
    const h = deckHealth(FIXTURE_MATCHES.filter((m) => m.deckId === 'ember-rush'))
    expect(h.good.length + h.watch.length).toBeGreaterThan(0)
  })
})

describe('filter query strings', () => {
  it('round-trips a filter and leaves defaults out', () => {
    const f = { ...DEFAULT_FILTER, bo: 'Bo3' as const, format: 'Historic' as const }
    const q = filterToQuery(f)
    expect(q).toBe('bo=Bo3&format=Historic')
    expect(filterFromQuery(new URLSearchParams(q))).toEqual(f)
    expect(filterToQuery(DEFAULT_FILTER)).toBe('')
  })
  it('drops values it does not know', () => {
    expect(filterFromQuery(new URLSearchParams('bo=Bo5&period=1y&format=Vintage&deck=x'))).toEqual({ ...DEFAULT_FILTER, deckId: 'x' })
  })
})

describe('the format filter follows the game, not the deck', () => {
  const decks = [{ ...FIXTURE_DECKS[0], id: 'old-tml', format: 'Historic' as const }]
  const games = [
    g({ id: 'f1', deckId: 'old-tml', format: 'Timeless' }),
    g({ id: 'f2', deckId: 'old-tml', format: 'Other' }),
    g({ id: 'f3', deckId: 'old-tml' }),
  ]
  const ids = (format: 'Timeless' | 'Other' | 'Historic') => applyFilter(games, { ...DEFAULT_FILTER, format }, decks).map((m) => m.id)
  it('a Timeless game on a deck saved as Historic is Timeless', () => {
    expect(ids('Timeless')).toEqual(['f1'])
    expect(ids('Other')).toEqual(['f2'])
    // A game with no format of its own still goes by its deck.
    expect(ids('Historic')).toEqual(['f3'])
  })
  it('Timeless and Other survive the query string', () => {
    for (const format of ['Timeless', 'Other'] as const) {
      expect(filterFromQuery(new URLSearchParams(`format=${format}`)).format).toBe(format)
      expect(filterToQuery({ ...DEFAULT_FILTER, format })).toBe(`format=${format}`)
    }
  })
})
