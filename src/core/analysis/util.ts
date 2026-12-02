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
/**
 * How a match went: Arena's own match result when its games carry it (a game can be missing
 * from the log, or the opponent left between games), else worked out from the games.
 */
export function matchOutcome(gs: readonly MatchResult[]): 'win' | 'loss' | 'draw' {
  const arena = gs.find((g) => g.matchOutcome)?.matchOutcome
  if (arena) return arena
  const wins = gs.filter(won).length
  const losses = gs.filter((g) => !g.won && !g.draw).length
  if (wins > losses) return 'win'
  if (wins === losses && gs.some((g) => g.draw)) return 'draw'
  return 'loss'
}
export const matchWon = (gs: readonly MatchResult[]) => matchOutcome(gs) === 'win'
