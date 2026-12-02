import { groupMatches, matchOutcome } from './analysis/util'
import type { Deck, Format, MatchResult } from './models'

export interface WinLoss {
  wins: number
  losses: number
  /** Drawn matches: neither a win nor a loss. */
  draws: number
}

/**
 * Wins, losses and draws in matches, as Arena and the old app count them: a Bo3 won
 * 2–1 is one win (its games stay in `summary` as game win rate). A drawn match is
 * a draw, never a loss. The match count is `wins + losses + draws`.
 */
export function record(games: readonly MatchResult[]): WinLoss {
  const r: WinLoss = { wins: 0, losses: 0, draws: 0 }
  for (const m of groupMatches(games)) {
    const o = matchOutcome(m)
    if (o === 'win') r.wins++
    else if (o === 'draw') r.draws++
    else r.losses++
  }
  return r
}

/** "32–22", or "32–22–1" when there are draws. */
export function formatRecord(r: WinLoss): string {
  return `${r.wins}–${r.losses}${r.draws ? `–${r.draws}` : ''}`
}

/** Matches in a record (draws included). */
export const matchCount = (r: WinLoss) => r.wins + r.losses + r.draws

/** Match win rate from 0 to 1 over decided matches (draws left out), or null when none is decided. */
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

/** Cards in a deck's main list (a Brawl deck's commander counts). */
export const deckSize = (d: Pick<Deck, 'cards'>) => d.cards.reduce((n, c) => n + c.count, 0)
