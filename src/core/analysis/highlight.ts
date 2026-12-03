/**
 * When a stat counts as standout or needs work (mockups/stat-highlights/SPEC.md §2).
 *
 * One test for every rate: an 80% Wilson interval on wins out of the sample.
 * Standout: rate ≥ 55% and the interval's low end above 50%. Needs work: rate ≤ 45%
 * and the high end below 50%. Below a stat's minimum sample there is no flag, only
 * an "Early · n of N" line. Streak, Last 10, average length, counts and ranks are
 * never flagged. Pure: no React.
 */

export type Flag = 'standout' | 'weak' | null

export const Z80 = 1.2816

/** Minimum samples per stat type. */
export const MIN = {
  /** A deck's matches (decided). */
  deck: 20,
  /** A format's matches (decided). */
  format: 20,
  /** Games against one opponent type (as `advice.ts`). */
  matchup: 8,
  /** Games a card was drawn (or cast). */
  card: 20,
  /** Games on each side of a play/draw or game 1/after sideboard gap. */
  split: 15,
  /** Games with a kept hand, for the mulligan rate. */
  mulligan: 30,
  /** All matches, for the overall match win rate. */
  overall: 50,
} as const

const STANDOUT_RATE = 0.55
const WEAK_RATE = 0.45
const MULLIGAN_WEAK = 0.25
const GAP_POINTS = 0.1

/** The Wilson score interval for k wins out of n, at z (80% by default). [0, 1] with no sample. */
export function wilson(k: number, n: number, z = Z80): [number, number] {
  if (n <= 0) return [0, 1]
  const p = k / n
  const z2 = z * z
  const denom = 1 + z2 / n
  const center = (p + z2 / (2 * n)) / denom
  const margin = (z * Math.sqrt((p * (1 - p)) / n + z2 / (4 * n * n))) / denom
  return [Math.max(0, center - margin), Math.min(1, center + margin)]
}

/** The rule: standout, needs work, or nothing (always nothing under `min`). */
export function flagRate(k: number, n: number, min: number): Flag {
  if (n <= 0 || n < min) return null
  const r = k / n
  const [lo, hi] = wilson(k, n)
  if (r >= STANDOUT_RATE && lo > 0.5) return 'standout'
  if (r <= WEAK_RATE && hi < 0.5) return 'weak'
  return null
}

/** How clearly a rate sits off even: the bound's distance from 50% (low end for a winning rate, high end for a losing one). */
export function rateStrength(k: number, n: number): number {
  if (n <= 0) return 0
  const [lo, hi] = wilson(k, n)
  return k / n >= 0.5 ? lo - 0.5 : 0.5 - hi
}

/** "Early · 10 of 20". */
export const earlyLine = (n: number, min: number) => `Early · ${n} of ${min}`

export interface Judged {
  flag: Flag
  /** For `pickFlags`: 0 when not flagged. */
  strength: number
  /** The "Early · n of N" line when there are some games but fewer than the minimum; else null. */
  early: string | null
}

/** A rate's flag, its strength and, under the minimum, how far along it is. */
export function judgeRate(k: number, n: number, min: number): Judged {
  const flag = flagRate(k, n, min)
  return { flag, strength: flag ? rateStrength(k, n) : 0, early: n > 0 && n < min ? earlyLine(n, min) : null }
}

/**
 * Flags stay rare: in one group of tiles (a deck grid, a format strip, a KPI row, a table) at most one
 * standout and one needs work, the strongest of each. Every item maps to its final flag.
 */
export function pickFlags<T>(items: readonly T[], score: (t: T) => Flag, strength: (t: T) => number): Map<T, Flag> {
  const out = new Map<T, Flag>()
  let good: { t: T; s: number } | null = null
  let bad: { t: T; s: number } | null = null
  for (const t of items) {
    out.set(t, null)
    const f = score(t)
    if (!f) continue
    const s = strength(t)
    if (f === 'standout' && (!good || s > good.s)) good = { t, s }
    if (f === 'weak' && (!bad || s > bad.s)) bad = { t, s }
  }
  if (good) out.set(good.t, 'standout')
  if (bad) out.set(bad.t, 'weak')
  return out
}

/** `pickFlags` over match records (wins out of decided matches), e.g. a grid of decks or formats. */
export function recordFlags<T>(items: readonly T[], rec: (t: T) => { wins: number; losses: number }, min: number): Map<T, Flag> {
  return pickFlags(items, (t) => { const r = rec(t); return flagRate(r.wins, r.wins + r.losses, min) }, (t) => { const r = rec(t); return rateStrength(r.wins, r.wins + r.losses) })
}

export interface Side { k: number; n: number }

/**
 * Two sides of one split (on the play vs on the draw, game 1 vs after sideboarding): the lower side
 * needs work when both have the minimum, their 80% intervals don't overlap and the gap is 10 points
 * or more. Never standout.
 */
export function flagGap(a: Side, b: Side, min: number = MIN.split): { a: Flag; b: Flag } {
  const none = { a: null, b: null }
  if (a.n < min || b.n < min) return none
  const ra = a.k / a.n
  const rb = b.k / b.n
  if (Math.abs(ra - rb) < GAP_POINTS - 1e-9) return none
  const [loA, hiA] = wilson(a.k, a.n)
  const [loB, hiB] = wilson(b.k, b.n)
  const apart = hiA < loB || hiB < loA
  if (!apart) return none
  return ra < rb ? { a: 'weak', b: null } : { a: null, b: 'weak' }
}

/** Mulligan rate: needs work at 25% or more over at least 30 games; never standout. */
export function flagMulligan(mulligans: number, n: number, min: number = MIN.mulligan): Flag {
  if (n <= 0 || n < min) return null
  return mulligans / n >= MULLIGAN_WEAK ? 'weak' : null
}

/** The flag in a sentence, for the chip's title and screen readers; '' with no flag. */
export function whyLine(flag: Flag, k: number, n: number, unit: string): string {
  if (!flag || n <= 0) return ''
  const p = `${Math.round((k / n) * 100)}% over ${n} ${unit}`
  return flag === 'standout' ? `Standout: ${p}, above even, even allowing for luck` : `Needs work: ${p}, below even, even allowing for luck`
}
