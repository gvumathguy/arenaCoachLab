/**
 * The stat-highlight rule (highlight.ts) applied to a set of games: the overall rates and the
 * Summary pairs. Pages pass their filtered games, so flags follow the page's filters.
 */
import type { MatchResult } from '../models'
import { record } from '../stats'
import { flagGap, flagMulligan, flagRate, MIN, pickFlags, rateStrength, whyLine, type Flag, type Side } from './highlight'
import { hasHand } from './util'

const side = (gs: readonly MatchResult[]): Side => ({ k: gs.filter((g) => g.won).length, n: gs.length })
const pctOf = (s: Side) => (s.n ? `${Math.round((s.k / s.n) * 100)}%` : '—')

export interface StatFlag { flag: Flag; why: string }
const none: StatFlag = { flag: null, why: '' }

/** Game and match win rate over every game: flagged from 50 games / 50 decided matches, one of each at most. */
export function overallFlags(games: readonly MatchResult[]): { game: StatFlag; match: StatFlag } {
  const g = side(games)
  const r = record(games)
  const m = { k: r.wins, n: r.wins + r.losses }
  const items = [{ id: 'game', s: g, unit: 'games' }, { id: 'match', s: m, unit: 'matches' }]
  const picked = pickFlags(items, (x) => flagRate(x.s.k, x.s.n, MIN.overall), (x) => rateStrength(x.s.k, x.s.n))
  const of = (i: number): StatFlag => {
    const f = picked.get(items[i]) ?? null
    return f ? { flag: f, why: whyLine(f, items[i].s.k, items[i].s.n, items[i].unit) } : none
  }
  return { game: of(0), match: of(1) }
}

export type SummaryKey = 'onPlay' | 'onDraw' | 'game1' | 'postBoard' | 'mulligan'

/**
 * The Summary's pairs: the lower side of play/draw and of game 1/after sideboarding needs work when
 * the gap is beyond luck (15 games a side); the mulligan rate needs work at 25%+ over 30 games.
 * Never standout. At most one flag in the group (the strongest).
 */
export function summaryFlags(games: readonly MatchResult[]): Partial<Record<SummaryKey, StatFlag>> {
  const play = side(games.filter((g) => g.onPlay))
  const draw = side(games.filter((g) => g.onPlay === false))
  const g1 = side(games.filter((g) => g.bo === 'Bo3' && g.gameNo === 1))
  const pb = side(games.filter((g) => g.postBoard))
  const handed = games.filter(hasHand)
  const mulls = handed.filter((g) => (g.keptCards ?? 7) < 7).length
  const pd = flagGap(play, draw)
  const sb = flagGap(g1, pb)
  const gap = (a: Side, b: Side) => (a.n && b.n ? Math.abs(a.k / a.n - b.k / b.n) : 0)
  const cands: { key: SummaryKey; flag: Flag; strength: number; why: string }[] = [
    { key: 'onPlay', flag: pd.a, strength: gap(play, draw), why: `Needs work: ${pctOf(play)} on the play against ${pctOf(draw)} on the draw, a gap beyond luck` },
    { key: 'onDraw', flag: pd.b, strength: gap(play, draw), why: `Needs work: ${pctOf(draw)} on the draw against ${pctOf(play)} on the play, a gap beyond luck` },
    { key: 'game1', flag: sb.a, strength: gap(g1, pb), why: `Needs work: ${pctOf(g1)} in game 1 against ${pctOf(pb)} after sideboarding, a gap beyond luck` },
    { key: 'postBoard', flag: sb.b, strength: gap(g1, pb), why: `Needs work: ${pctOf(pb)} after sideboarding against ${pctOf(g1)} in game 1, a gap beyond luck` },
    { key: 'mulligan', flag: flagMulligan(mulls, handed.length), strength: handed.length ? mulls / handed.length - 0.25 : 0,
      why: `Needs work: you mulliganed in ${handed.length ? Math.round((mulls / handed.length) * 100) : 0}% of ${handed.length} games (most decks: 10–20%)` },
  ]
  const picked = pickFlags(cands, (c) => c.flag, (c) => c.strength)
  const out: Partial<Record<SummaryKey, StatFlag>> = {}
  for (const c of cands) { const f = picked.get(c); if (f) out[c.key] = { flag: f, why: c.why } }
  return out
}
