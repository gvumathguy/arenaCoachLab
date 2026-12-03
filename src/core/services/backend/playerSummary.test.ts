import { describe, expect, it } from 'vitest'
import type { Deck, MatchResult } from '../../models'
import { SUMMARY_MAX_BYTES, buildPlayerSummary, decodeCounts, keepLiveBoards, summaryBytes, summaryFingerprint } from './playerSummary'

const NOW = new Date('2026-12-03T15:00:00.000Z')
const deck = (over: Partial<Deck> = {}): Deck => ({ id: 'd1', name: 'Mono Red', format: 'Standard', colors: ['R'], cards: [], ...over })
const g = (over: Partial<MatchResult> = {}): MatchResult => ({
  id: 'g1', matchId: 'm1', gameNo: 1, deckId: 'd1', playedAt: '2026-12-02T10:00:00.000Z', won: true, opponentColors: [], turns: 6, bo: 'Bo1',
  onPlay: true, keptCards: 7, minutes: 10, matchOutcome: 'win', opening: ['Shock'], drawn: ['Shock', 'Monastery Swiftspear'], ...over,
})
const decks = new Map([['d1', deck()], ['d2', deck({ id: 'd2', name: 'Esper Control', format: 'Pioneer' })], ['b1', deck({ id: 'b1', name: 'Atraxa brew', format: 'Brawl' })]])
const build = (games: MatchResult[]) => buildPlayerSummary(games, (id) => decks.get(id), NOW)

describe('buildPlayerSummary (live player_summary.dart, version 1)', () => {
  it('counts each day per format and Bo1/Bo3 bucket, in the live field order', () => {
    const s = build([
      g(),
      g({ id: 'g2', matchId: 'm2', won: false, onPlay: false, keptCards: 6, minutes: 5, matchOutcome: 'loss' }),
    ])
    expect(s.v).toBe(1)
    expect(s.asOf).toBe('2026-12-03')
    const d = s.d as Record<string, Record<string, string>>
    // matches, match wins, games, wins, play games, play wins, draw games, draw wins, mulligans, timed games, seconds
    expect(d['2026-12-02']['Standard|Bo1']).toBe('2,1,2,1,1,1,1,0,1,2,900')
    expect(decodeCounts(d['2026-12-02']['Standard|Bo1'])).toEqual([2, 1, 2, 1, 1, 1, 1, 0, 1, 2, 900])
  })

  it('counts a Bo3 match once, on the day and in the bucket of its last game', () => {
    const s = build([
      g({ id: 'a1', matchId: 'bo3', gameNo: 1, bo: 'Bo3', playedAt: '2026-12-01T23:50:00.000Z', deckId: 'd2', format: 'Pioneer', matchOutcome: 'win' }),
      g({ id: 'a2', matchId: 'bo3', gameNo: 2, bo: 'Bo3', playedAt: '2026-12-02T00:10:00.000Z', deckId: 'd2', format: 'Pioneer', won: false, matchOutcome: 'win' }),
      g({ id: 'a3', matchId: 'bo3', gameNo: 3, bo: 'Bo3', playedAt: '2026-12-02T00:30:00.000Z', deckId: 'd2', format: 'Pioneer', matchOutcome: 'win' }),
    ])
    const d = s.d as Record<string, Record<string, string>>
    expect(decodeCounts(d['2026-12-01']['Pioneer|Bo3']).slice(0, 4)).toEqual([0, 0, 1, 1])
    expect(decodeCounts(d['2026-12-02']['Pioneer|Bo3']).slice(0, 4)).toEqual([1, 1, 2, 1])
  })

  it('names Brawl by its variant and other constructed formats as live does', () => {
    const s = build([
      g({ id: 'b', matchId: 'b', deckId: 'b1', format: 'Brawl', brawlVariant: 'Historic Brawl', commander: 'Atraxa, Grand Unifier' }),
      g({ id: 'o', matchId: 'o', format: 'Other' }),
      g({ id: 'l', matchId: 'l', format: 'Limited', bo: 'Bo3' }),
    ])
    expect(Object.keys((s.d as Record<string, object>)['2026-12-02']).sort()).toEqual(['Historic Brawl|Bo1', 'Limited|Bo3', 'Other constructed|Bo1'])
    const all = (s.t as Record<string, Record<string, Record<string, unknown>>>).all
    expect(all['Historic Brawl|Bo1'].c).toEqual({ 'Atraxa, Grand Unifier': [1, 1] })
  })

  it('keeps leaderboards per window: decks and cards seen, the last 30 days apart', () => {
    const s = build([g(), g({ id: 'old', matchId: 'old', playedAt: '2026-10-01T10:00:00.000Z', won: false, matchOutcome: 'loss' })])
    const t = s.t as Record<string, Record<string, Record<string, Record<string, number[]>>>>
    expect(t.all['Standard|Bo1'].k).toEqual({ 'Mono Red': [2, 1] })
    expect(t['30d']['Standard|Bo1'].k).toEqual({ 'Mono Red': [1, 1] })
    expect(t.all['Standard|Bo1'].cd).toEqual({ 'Monastery Swiftspear': [2, 1], Shock: [2, 1] })
  })

  it('moves days older than 91 into months, and holds nothing about the player (no uid, name or opponent)', () => {
    const s = build([g({ playedAt: '2026-06-15T10:00:00.000Z', opponentName: 'Rival#1' })])
    expect(Object.keys(s.d as object)).toEqual([])
    expect(Object.keys(s.mo as object)).toEqual(['2026-06'])
    expect(JSON.stringify(s)).not.toContain('Rival')
  })

  it('stays under the size the rules and live allow, shrinking leaderboards first', () => {
    const many: MatchResult[] = []
    for (let i = 0; i < 3000; i++) {
      const day = new Date(NOW.getTime() - (i % 400) * 86_400_000).toISOString()
      many.push(g({ id: `x${i}`, matchId: `x${i}`, playedAt: day, format: (['Standard', 'Pioneer', 'Historic', 'Timeless', 'Limited'] as const)[i % 5], opening: [`Card ${i % 97}`], drawn: [`Card ${(i * 7) % 89}`], deckId: i % 2 ? 'd1' : 'd2' }))
    }
    const s = build(many)
    expect(summaryBytes(s)).toBeLessThanOrEqual(SUMMARY_MAX_BYTES)
    expect(Object.keys(s.d as object).length).toBeLessThanOrEqual(92)
    expect(Object.keys(s.mo as object).length).toBeLessThanOrEqual(60)
  })

  it('fingerprints the content, ignoring asOf (a new day alone is no change)', () => {
    const a = build([g()])
    const b = { ...a, asOf: '2026-12-04' }
    expect(summaryFingerprint(a)).toBe(summaryFingerprint(b))
    expect(summaryFingerprint(a)).not.toBe(summaryFingerprint(build([g(), g({ id: 'g2', matchId: 'm2' })])))
  })

  it('keeps the old app’s archetype (a) and matchup (x) boards per window and bucket', () => {
    const lab = build([g()])
    const live = {
      v: 1, asOf: '2026-12-02', d: { '2026-12-02': { 'Standard|Bo1': '9,9,9,9,0,0,0,0,0,0,0' } }, mo: {},
      t: {
        all: { 'Standard|Bo1': { a: { Burn: [3, 2] }, x: { 'Burn vs Control': [2, 1] }, k: { Old: [1, 0] } }, 'Direct games': { x: { 'Burn vs Ramp': [1, 1] } } },
        '30d': { 'Standard|Bo1': { a: { Burn: [1, 1] } }, 'Pioneer|Bo3': { k: { Lab: [1, 1] } } },
      },
    }
    const out = keepLiveBoards(lab, live)
    const t = out.t as Record<string, Record<string, Record<string, unknown>>>
    // The Lab's own boards and days win; live's a/x come along, in the same buckets.
    expect(t.all['Standard|Bo1']).toEqual({ k: { 'Mono Red': [1, 1] }, cd: expect.any(Object), a: { Burn: [3, 2] }, x: { 'Burn vs Control': [2, 1] } })
    expect(t.all['Direct games']).toEqual({ x: { 'Burn vs Ramp': [1, 1] } })
    expect(t['30d']['Standard|Bo1']).toMatchObject({ a: { Burn: [1, 1] }, k: { 'Mono Red': [1, 1] } })
    expect(t['30d']).not.toHaveProperty('Pioneer|Bo3')
    expect(out.d).toEqual(lab.d)
    expect(Object.keys(out).sort()).toEqual(['asOf', 'd', 'mo', 't', 'v'])
    expect(keepLiveBoards(lab, undefined)).toEqual(lab)
  })

  it('still fits with the kept boards: months go first, then matchups', () => {
    const lab = build([g()])
    const big = (n: number) => Object.fromEntries(Array.from({ length: n }, (_, i) => [`Archetype ${i} with a long enough name`, [i, 1]]))
    const live = { t: { all: Object.fromEntries(Array.from({ length: 30 }, (_, i) => [`Fmt${i}|Bo1`, { a: big(8), x: big(12) }])) } }
    const out = keepLiveBoards(lab, live)
    expect(summaryBytes(out)).toBeLessThanOrEqual(SUMMARY_MAX_BYTES)
    expect(Object.keys((out.t as Record<string, object>).all).length).toBeLessThanOrEqual(30)
  })
})
