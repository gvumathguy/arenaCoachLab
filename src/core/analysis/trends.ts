import type { MatchResult } from '../models'
import { byDate, rate, won } from './util'

/** A game's month (`yyyy-mm`) in the player's local calendar, like the period filters. */
function localMonth(playedAt: string): string {
  const d = new Date(playedAt)
  return Number.isFinite(d.getTime()) ? `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}` : playedAt.slice(0, 7)
}

/** Games and win rate per local month, oldest first. */
export function monthly(games: readonly MatchResult[]): { month: string; games: number; winRate: number | null }[] {
  const by = new Map<string, MatchResult[]>()
  for (const g of games) { const k = localMonth(g.playedAt); by.set(k, [...(by.get(k) ?? []), g]) }
  return [...by.entries()].sort(([a], [b]) => a.localeCompare(b)).map(([month, gs]) => ({ month, games: gs.length, winRate: rate(gs, won) }))
}

/** Win rate over each run of `window` games, oldest first. Empty when there are fewer games. */
export function rolling(games: readonly MatchResult[], window = 20): { i: number; winRate: number }[] {
  const sorted = [...games].sort(byDate)
  const out: { i: number; winRate: number }[] = []
  for (let i = window - 1; i < sorted.length; i++) {
    out.push({ i, winRate: sorted.slice(i - window + 1, i + 1).filter(won).length / window })
  }
  return out
}
