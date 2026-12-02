import { DAY_MS, nowMs } from '../clock'
import type { Bo, Deck, Format, MatchResult } from '../models'
import { gameFormat } from '../stats'

export interface GameFilter {
  bo: 'all' | Bo
  period: 'all' | '90d' | '30d' | '7d'
  deckId: string | 'all'
  format: Format | 'all'
}

export const DEFAULT_FILTER: GameFilter = { bo: 'all', period: 'all', deckId: 'all', format: 'all' }

const BOS: readonly GameFilter['bo'][] = ['all', 'Bo1', 'Bo3']
const PERIODS: readonly GameFilter['period'][] = ['all', '90d', '30d', '7d']
/** Every format a game can be filed under, in menu order (the filter bar lists the same). */
export const FILTER_FORMATS: readonly GameFilter['format'][] = ['all', 'Standard', 'Historic', 'Pioneer', 'Timeless', 'Other', 'Limited', 'Brawl']

/** Reads a filter from a query string (?bo=&period=&deck=&format=); unknown values fall back to the default. */
export function filterFromQuery(q: URLSearchParams): GameFilter {
  const pick = <T extends string>(key: string, ok: readonly T[], dflt: T): T => {
    const v = q.get(key) as T | null
    return v !== null && ok.includes(v) ? v : dflt
  }
  return {
    bo: pick('bo', BOS, DEFAULT_FILTER.bo),
    period: pick('period', PERIODS, DEFAULT_FILTER.period),
    deckId: q.get('deck') || DEFAULT_FILTER.deckId,
    format: pick('format', FILTER_FORMATS, DEFAULT_FILTER.format),
  }
}

/** The query string for a filter, leaving out defaults ('' for the default filter). */
export function filterToQuery(f: GameFilter): string {
  const out = new URLSearchParams()
  if (f.bo !== DEFAULT_FILTER.bo) out.set('bo', f.bo)
  if (f.period !== DEFAULT_FILTER.period) out.set('period', f.period)
  if (f.deckId !== DEFAULT_FILTER.deckId) out.set('deck', f.deckId)
  if (f.format !== DEFAULT_FILTER.format) out.set('format', f.format)
  return out.toString()
}

const DAYS: Record<GameFilter['period'], number> = { all: Infinity, '90d': 90, '30d': 30, '7d': 7 }

export function applyFilter(games: readonly MatchResult[], f: GameFilter, decks: readonly Deck[]): MatchResult[] {
  const cutoff = nowMs() - DAYS[f.period] * DAY_MS
  // The format a game was played in (its own, else its deck's), as the format pages count it.
  const byId = new Map(decks.map((d) => [d.id, d]))
  const deckOf = (id: string) => byId.get(id)
  return games.filter((m) =>
    (f.bo === 'all' || (m.bo ?? 'Bo1') === f.bo) &&
    (f.deckId === 'all' || m.deckId === f.deckId) &&
    (f.format === 'all' || gameFormat(m, deckOf) === f.format) &&
    Date.parse(m.playedAt) >= cutoff)
}
