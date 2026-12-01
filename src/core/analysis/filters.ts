import { DAY_MS, NOW_MS } from '../clock'
import type { Bo, Deck, Format, MatchResult } from '../models'

export interface GameFilter {
  bo: 'all' | Bo
  period: 'all' | '90d' | '30d' | '7d'
  deckId: string | 'all'
  format: Format | 'all'
}

export const DEFAULT_FILTER: GameFilter = { bo: 'all', period: 'all', deckId: 'all', format: 'all' }

const DAYS: Record<GameFilter['period'], number> = { all: Infinity, '90d': 90, '30d': 30, '7d': 7 }

export function applyFilter(games: readonly MatchResult[], f: GameFilter, decks: readonly Deck[]): MatchResult[] {
  const cutoff = NOW_MS - DAYS[f.period] * DAY_MS
  const formatOf = new Map(decks.map((d) => [d.id, d.format]))
  return games.filter((m) =>
    (f.bo === 'all' || (m.bo ?? 'Bo1') === f.bo) &&
    (f.deckId === 'all' || m.deckId === f.deckId) &&
    (f.format === 'all' || formatOf.get(m.deckId) === f.format) &&
    Date.parse(m.playedAt) >= cutoff)
}
