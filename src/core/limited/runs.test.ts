import { describe, expect, it } from 'vitest'
import { FIXTURE_RUNS, FIXTURE_MATCHES } from '../fixtures'
import { realPlayerLog } from '../log/fixtures/realPlayer'
import type { MatchResult } from '../models'
import { buildRuns, gamesByRun, gamesOfRun, isTrophy, runsAmong, runSlots } from './runs'

const data = realPlayerLog().imported()
const deckOf = (id: string) => data.decks.find((d) => d.id === id)
const runs = buildRuns(data.matches, deckOf)
const byDeck = (id: string) => runs.find((r) => r.deckId === id)!

describe('Limited runs from the player’s own games', () => {
  it('one run per event entry, oldest first', () => {
    expect(runs.map((r) => r.deckId)).toEqual(['draft-1', 'quick-1', 'draft-2', 'trad-1', 'draft-3'])
  })
  it('a Premier Draft ends at 7 wins: record, kind, set and a trophy', () => {
    const r = byDeck('draft-1')
    expect(r).toMatchObject({ kind: 'Premier Draft', setName: 'DSK', wins: 7, losses: 2, active: false, status: 'finished', bo: 'Bo1' })
    expect(isTrophy(r)).toBe(true)
    expect(r.startedAt).toBe(gamesOfRun(r, data.matches)[0].playedAt)
    expect(gamesOfRun(r, data.matches)).toHaveLength(9)
  })
  it('a run ends at 3 losses, without a trophy', () => {
    const r = byDeck('quick-1')
    expect(r).toMatchObject({ kind: 'Quick Draft', setName: 'FDN', wins: 1, losses: 3, status: 'finished', active: false })
    expect(isTrophy(r)).toBe(false)
  })
  it('a new entry of the same event ends the one left unfinished; the newest is in progress', () => {
    expect(byDeck('draft-2')).toMatchObject({ wins: 1, losses: 1, status: 'dropped', active: false })
    expect(byDeck('draft-3')).toMatchObject({ wins: 2, losses: 0, status: 'inProgress', active: true })
  })
  it('a Traditional Draft counts matches (a 2–1 is one win) and ends after three; 3–0 is the trophy', () => {
    const r = byDeck('trad-1')
    expect(r).toMatchObject({ kind: 'Traditional Draft', setName: 'DSK', wins: 3, losses: 0, status: 'finished', bo: 'Bo3' })
    expect(isTrophy(r)).toBe(true)
    expect(gamesOfRun(r, data.matches)).toHaveLength(7)
    expect(runSlots(r)).toEqual({ wins: 3, losses: 3 })
    expect(runSlots(byDeck('draft-1'))).toEqual({ wins: 7, losses: 3 })
  })
  it('a run id is stable and safe in a URL, and no prize or picks are made up', () => {
    const r = byDeck('draft-1')
    expect(r.id).toBe('run-p1-1')
    expect(encodeURIComponent(r.id)).toBe(r.id)
    expect(r.gems).toBeUndefined()
    expect(r.picks).toEqual([])
    expect(buildRuns(data.matches, deckOf).map((x) => x.id)).toEqual(runs.map((x) => x.id))
  })
  it('only Limited games make runs, and a drawn game is neither a win nor a loss', () => {
    expect(runs.flatMap((r) => gamesOfRun(r, data.matches)).every((g) => g.format === 'Limited')).toBe(true)
    const g = (id: string, p: Partial<MatchResult>): MatchResult => ({ id, deckId: 'd', playedAt: `2026-11-0${id}T10:00:00Z`, won: true, opponentColors: [], turns: 5, format: 'Limited', eventId: 'Sealed_DSK_20240924', ...p })
    const [r] = buildRuns([g('1', {}), g('2', { won: false, draw: true }), g('3', { won: false })], () => undefined)
    expect(r).toMatchObject({ kind: 'Sealed', wins: 1, losses: 1, active: true })
    expect(buildRuns([g('1', { format: 'Standard', eventId: 'Ladder' })], () => undefined)).toEqual([])
  })
  it('a game with no format of its own counts by its deck’s', () => {
    const g: MatchResult = { id: 'o1', deckId: 'ld', playedAt: '2026-11-01T10:00:00Z', won: true, opponentColors: [], turns: 5, eventId: 'QuickDraft_FDN_20241112' }
    expect(buildRuns([g], () => ({ format: 'Limited' }))).toHaveLength(1)
    expect(buildRuns([g], () => ({ format: 'Standard' }))).toHaveLength(0)
  })
  it('an event with no set (a cube) goes by its name', () => {
    const g: MatchResult = { id: 'c1', deckId: 'd', playedAt: '2026-11-01T10:00:00Z', won: true, opponentColors: [], turns: 5, format: 'Limited', eventId: 'PowerCube_20260101', eventName: 'Cube' }
    expect(buildRuns([g], () => undefined)[0]).toMatchObject({ kind: 'Cube', setName: 'Power Cube' })
  })
})

describe('demo runs', () => {
  it('still find their games by run id', () => {
    for (const r of FIXTURE_RUNS) expect(gamesOfRun(r, FIXTURE_MATCHES).length).toBe(FIXTURE_MATCHES.filter((m) => m.runId === r.id).length)
    expect(gamesOfRun(FIXTURE_RUNS[1], FIXTURE_MATCHES)).toHaveLength(8)
    expect(isTrophy(FIXTURE_RUNS[1])).toBe(true)
  })
})

describe('a Bo3 match the log leaves undecided', () => {
  const g = (id: string, matchId: string, p: Partial<MatchResult>): MatchResult => ({ id, matchId, deckId: 'd', playedAt: `2026-11-0${id}T10:00:00Z`, won: true, opponentColors: [], turns: 5, format: 'Limited', bo: 'Bo3', eventId: 'TradDraft_DSK_20240924', ...p })
  it('is neither a win nor a loss without Arena’s result and two games either way', () => {
    expect(buildRuns([g('1', 'A', {})], () => undefined)[0]).toMatchObject({ wins: 0, losses: 0, active: true })
    expect(buildRuns([g('1', 'A', { won: false })], () => undefined)[0]).toMatchObject({ wins: 0, losses: 0 })
    expect(buildRuns([g('1', 'A', {}), g('2', 'A', { won: false })], () => undefined)[0]).toMatchObject({ wins: 0, losses: 0 })
  })
  it('counts with two games won or lost, or with Arena’s result', () => {
    expect(buildRuns([g('1', 'A', {}), g('2', 'A', {})], () => undefined)[0]).toMatchObject({ wins: 1, losses: 0 })
    expect(buildRuns([g('1', 'A', { won: false }), g('2', 'A', { won: false })], () => undefined)[0]).toMatchObject({ wins: 0, losses: 1 })
    // The opponent left after game 1: Arena says the match is won.
    expect(buildRuns([g('1', 'A', { matchOutcome: 'win' })], () => undefined)[0]).toMatchObject({ wins: 1, losses: 0 })
  })
})

describe('runs under a filter (the live app regroups them from the games left)', () => {
  it('every game shown: the runs as they are', () => {
    expect(runsAmong(runs, data.matches, data.matches, deckOf)).toBe(runs)
  })
  it('the player’s runs are regrouped from the shown games, keeping their ids so they still open', () => {
    const r = byDeck('draft-1')
    const its = gamesOfRun(r, data.matches)
    // Only the run's last three games are in the period.
    const shown = its.slice(-3)
    const out = runsAmong(runs, data.matches, shown, deckOf)
    expect(out).toHaveLength(1)
    expect(out[0].id).toBe(r.id)
    expect(out[0].wins + out[0].losses).toBe(3)
    expect(out[0]).toMatchObject({ status: 'inProgress', active: true })
    expect(isTrophy(out[0])).toBe(false)
  })
  it('demo runs (their games carry the run id) count only the shown games, and keep a prize only when whole', () => {
    const run = FIXTURE_RUNS.find((x) => x.id === 'run-1')!
    const all = FIXTURE_MATCHES
    const its = gamesOfRun(run, all)
    const part = its.slice(0, 3)
    const [cut] = runsAmong(FIXTURE_RUNS, all, part, () => undefined)
    expect(cut.id).toBe('run-1')
    expect(cut.wins).toBe(part.filter((g) => g.won).length)
    expect(cut.losses).toBe(part.filter((g) => !g.won).length)
    expect(cut.gems).toBeUndefined()
    expect(cut.active).toBe(true)
    const [whole] = runsAmong(FIXTURE_RUNS, all, its, () => undefined)
    expect(whole).toEqual(run)
  })
  it('gamesByRun gives each run its games in one pass, the same as gamesOfRun', () => {
    const by = gamesByRun(runs, data.matches)
    for (const r of runs) expect(by.get(r.id)).toEqual(gamesOfRun(r, data.matches))
    const demo = gamesByRun(FIXTURE_RUNS, FIXTURE_MATCHES)
    for (const r of FIXTURE_RUNS) expect(demo.get(r.id) ?? []).toEqual(gamesOfRun(r, FIXTURE_MATCHES))
  })
})
