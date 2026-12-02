import { groupMatches, matchWon } from './analysis/util'
import type { Deck, Format, MatchResult } from './models'

/**
 * Wins and losses in matches, as Arena and the old app count them: a Bo3 won
 * 2–1 is one win (its games stay in `summary` as game win rate).
 */
export function record(games: readonly MatchResult[]): { wins: number; losses: number } {
  const ms = groupMatches(games)
  const wins = ms.filter(matchWon).length
  return { wins, losses: ms.length - wins }
}

/** Match win rate from 0 to 1, or null when there are no games. */
export function winRate(games: readonly MatchResult[]): number | null {
  const r = record(games)
  return r.wins + r.losses ? r.wins / (r.wins + r.losses) : null
}

/** The format a game was played in: its own (from the event), else its deck's. */
export function gameFormat(m: Pick<MatchResult, 'format' | 'deckId'>, deckOf: (id: string) => Pick<Deck, 'format'> | undefined): Format | undefined {
  return m.format ?? deckOf(m.deckId)?.format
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
