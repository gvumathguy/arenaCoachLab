import { describe, expect, it } from 'vitest'
import {
  FIXTURE_COMMANDERS, FIXTURE_DECKS, FIXTURE_LADDERS, FIXTURE_MATCHES, FIXTURE_RANKS, FIXTURE_RUNS, SYNC_NEW_MATCHES,
} from '../fixtures'
import { record } from '../stats'

const cardCount = (id: string) => FIXTURE_DECKS.find((d) => d.id === id)!.cards.reduce((n, c) => n + c.count, 0)
const games = (id: string) => FIXTURE_MATCHES.filter((m) => m.deckId === id)
const rec = (id: string) => { const r = record(games(id)); return `${r.wins}–${r.losses}` }

describe('rich fixtures', () => {
  it('has 14 decks across every format', () => {
    expect(FIXTURE_DECKS).toHaveLength(14)
    for (const f of ['Standard', 'Historic', 'Pioneer', 'Limited', 'Brawl'] as const) {
      expect(FIXTURE_DECKS.some((d) => d.format === f), f).toBe(true)
    }
  })

  it('keeps the original five decks and records', () => {
    expect(rec('ember-rush')).toBe('10–6')
    expect(rec('tidal-ward')).toBe('6–8')
    expect(rec('rootrot')).toBe('6–6')
    expect(rec('prism-court')).toBe('2–8')
    expect(rec('clockwork')).toBe('6–2')
    expect(SYNC_NEW_MATCHES).toHaveLength(6)
  })

  it('has about 400 games spanning September to November', () => {
    expect(FIXTURE_MATCHES.length).toBeGreaterThanOrEqual(350)
    expect(FIXTURE_MATCHES.length).toBeLessThanOrEqual(450)
    const months = new Set(FIXTURE_MATCHES.map((m) => m.playedAt.slice(0, 7)))
    expect([...months].sort()).toEqual(['2026-09', '2026-10', '2026-11'])
  })

  it('gives every game consistent detail', () => {
    for (const m of FIXTURE_MATCHES) {
      expect(m.timeline!.life).toHaveLength(m.turns)
      expect(m.landsByTurn!).toHaveLength(m.turns)
      expect([7, 6, 5]).toContain(m.keptCards)
      expect(m.minutes!).toBeGreaterThan(0)
      expect(m.opponentArchetype!.length).toBeGreaterThan(0)
      const [you, them] = m.timeline!.life[m.turns - 1]
      if (m.won) expect(them).toBeLessThanOrEqual(0)
      else expect(you).toBeLessThanOrEqual(0)
    }
  })

  it('groups Bo3 games into matches', () => {
    const bo3 = FIXTURE_MATCHES.filter((m) => m.bo === 'Bo3')
    expect(bo3.length).toBeGreaterThan(20)
    const byMatch = new Map<string, typeof bo3>()
    for (const g of bo3) byMatch.set(g.matchId!, [...(byMatch.get(g.matchId!) ?? []), g])
    for (const gs of byMatch.values()) {
      expect(gs.length).toBeGreaterThanOrEqual(2)
      expect(gs.length).toBeLessThanOrEqual(3)
      const sorted = [...gs].sort((a, b) => a.gameNo! - b.gameNo!)
      sorted.forEach((g, i) => { expect(g.gameNo).toBe(i + 1); expect(g.postBoard).toBe(i > 0) })
      const wins = gs.filter((g) => g.won).length
      expect(wins === 2 || gs.length - wins === 2).toBe(true)
    }
  })

  it('has decks of legal sizes', () => {
    for (const d of FIXTURE_DECKS) {
      const want = d.format === 'Limited' ? 40 : d.format === 'Brawl' ? 100 : 60
      expect(cardCount(d.id), d.name).toBe(want)
    }
  })

  it('has Limited runs that match their games', () => {
    expect(FIXTURE_RUNS).toHaveLength(6)
    for (const r of FIXTURE_RUNS) {
      expect(r.wins).toBeLessThanOrEqual(7)
      expect(r.losses).toBeLessThanOrEqual(3)
      const rg = FIXTURE_MATCHES.filter((m) => m.runId === r.id)
      expect(rec2(rg), r.id).toEqual({ wins: r.wins, losses: r.losses })
      expect(r.picks.length).toBeGreaterThan(0)
    }
  })

  it('links commanders, ladders and ranks to real things', () => {
    const ids = new Set(FIXTURE_DECKS.map((d) => d.id))
    expect(FIXTURE_COMMANDERS).toHaveLength(4)
    for (const c of FIXTURE_COMMANDERS) expect(ids.has(c.deckId)).toBe(true)
    for (const r of FIXTURE_RUNS) expect(ids.has(r.deckId)).toBe(true)
    expect(FIXTURE_LADDERS).toHaveLength(3)
    for (const l of FIXTURE_LADDERS) {
      expect(l.players.filter((p) => p.you)).toHaveLength(1)
      const pids = new Set(l.players.map((p) => p.id))
      for (const m of l.matches) { expect(pids.has(m.reporterId) && pids.has(m.opponentId)).toBe(true); expect([m.reporterId, m.opponentId]).toContain(m.winnerId) }
      // Ratings are never stored: standings come from the matches.
      for (const p of l.players) expect(p).not.toHaveProperty('rating')
    }
    expect([...new Set(FIXTURE_RANKS.map((r) => r.ladder))].sort()).toEqual(['Constructed', 'Limited'])
  })

  it('uses unique ids', () => {
    const all = [...FIXTURE_MATCHES, ...SYNC_NEW_MATCHES].map((m) => m.id)
    expect(new Set(all).size).toBe(all.length)
  })
})

function rec2(gs: { won: boolean }[]) { const wins = gs.filter((g) => g.won).length; return { wins, losses: gs.length - wins } }
