import type { MatchResult } from '../models'

/** Share of `xs` passing `fn`, or null when there are none. Never NaN. */
export function rate<T>(xs: readonly T[], fn: (x: T) => boolean): number | null {
  return xs.length ? xs.filter(fn).length / xs.length : null
}
export const won = (m: MatchResult) => m.won
export const avg = (xs: readonly number[]): number | null => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : null)
export const byDate = (a: MatchResult, b: MatchResult) => a.playedAt.localeCompare(b.playedAt)

/** Games grouped into matches (a Bo1 game is its own match), in date order. */
export function groupMatches(games: readonly MatchResult[]): MatchResult[][] {
  const map = new Map<string, MatchResult[]>()
  for (const g of [...games].sort(byDate)) {
    const key = g.matchId ?? g.id
    map.set(key, [...(map.get(key) ?? []), g])
  }
  return [...map.values()]
}
export const matchWon = (gs: readonly MatchResult[]) => gs.filter(won).length > gs.length / 2
