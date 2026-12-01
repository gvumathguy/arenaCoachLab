import type { Deck, MatchResult } from './models'

export function record(matches: readonly MatchResult[]): { wins: number; losses: number } {
  const wins = matches.filter((m) => m.won).length
  return { wins, losses: matches.length - wins }
}

/** Win rate from 0 to 1, or null when there are no matches. */
export function winRate(matches: readonly MatchResult[]): number | null {
  if (matches.length === 0) return null
  return record(matches).wins / matches.length
}

export function recent(matches: readonly MatchResult[], n: number): MatchResult[] {
  return [...matches].sort((a, b) => b.playedAt.localeCompare(a.playedAt)).slice(0, n)
}

export function deckSummary(_deck: Deck, matches: readonly MatchResult[]) {
  return {
    record: record(matches),
    winRate: winRate(matches),
    lastPlayed: recent(matches, 1)[0]?.playedAt ?? null,
  }
}

export function formatPercent(rate: number | null): string {
  return rate === null ? '—' : `${Math.round(rate * 100)}%`
}
