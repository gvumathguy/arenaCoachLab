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

/** Decks shown in pickers and grids: not hidden by the player (or handed out by Arena). */
export function visibleDecks<T extends { hidden?: boolean }>(decks: readonly T[]): T[] {
  return decks.filter((d) => !d.hidden)
}

/** "September to November" (UTC months) for a set of games; "" when none. */
export function monthSpan(matches: readonly { playedAt: string }[]): string {
  if (!matches.length) return ''
  const fmt = new Intl.DateTimeFormat('en', { month: 'long', timeZone: 'UTC' })
  const ts = matches.map((m) => Date.parse(m.playedAt)).filter(Number.isFinite)
  if (!ts.length) return ''
  const a = fmt.format(new Date(Math.min(...ts)))
  const b = fmt.format(new Date(Math.max(...ts)))
  return a === b ? a : `${a} to ${b}`
}
