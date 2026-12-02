import type { MatchResult } from '../models'

/** Share of `xs` passing `fn`, or null when there are none. Never NaN. */
export function rate<T>(xs: readonly T[], fn: (x: T) => boolean): number | null {
  return xs.length ? xs.filter(fn).length / xs.length : null
}
export const won = (m: MatchResult) => m.won
export const avg = (xs: readonly number[]): number | null => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : null)
/** A game's result as a letter: W, L, or D for a draw. */
export type GameLetter = 'W' | 'L' | 'D'
export const letter = (m: MatchResult): GameLetter => (m.won ? 'W' : m.draw ? 'D' : 'L')
/** "6–3", or "6–3–1" when there are draws. */
export function lastTally(ls: readonly GameLetter[]): string {
  const n = (x: GameLetter) => ls.filter((l) => l === x).length
  return `${n('W')}–${n('L')}${n('D') ? `–${n('D')}` : ''}`
}
/** The dot class for a result (draws are neutral). */
export const letterClass = (l: GameLetter) => (l === 'W' ? 'is-w' : l === 'D' ? 'is-d' : 'is-l')
/** A game with a kept hand: one conceded at the mulligan prompt, or filled in from the room's result, has none. */
export const hasHand = (g: MatchResult) => g.keptCards != null || g.landsInOpener != null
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
