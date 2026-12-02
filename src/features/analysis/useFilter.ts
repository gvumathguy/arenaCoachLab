import { useEffect, useMemo, useState } from 'react'
import { useSearchParams } from 'react-router'
import {
  applyFilter, clearFilters, dayKey, filterFromQuery, filterOptions, filterParams, filterToQuery,
  type FilterKey, type FilterOptions, type GameFilter,
} from '../../core/analysis/filters'
import { nowMs } from '../../core/clock'
import type { Commander, Deck, LimitedRun, MatchResult } from '../../core/models'
import { useSessionState } from '../../hooks/useSessionState'
import { useDecks } from '../../core/services/appServices'

/** A page's filters: which ones it offers, and where the last choice is kept for the session. */
export interface FilterScope {
  storage: string
  keys: readonly FilterKey[]
}

/**
 * Each filtered page's own filter, as the live app has them (dashboard_filter.dart): the main
 * Dashboard filters by formats, period, match type and queue; Constructed by deck, period, match
 * type and queue (its format is the page's tabs); Limited by set, period and match type; Brawl by
 * variant, commander, deck, period and queue (Brawl is best of 1 only); deck pages by period and
 * match type, shared by every deck.
 */
export const FILTER_SCOPES = {
  analysis: { storage: 'acl-analysis-filter', keys: ['bo', 'period', 'deck', 'format'] },
  dashboard: { storage: 'acl-dashboard-filter', keys: ['group', 'period', 'bo', 'queue'] },
  constructed: { storage: 'acl-constructed-filter', keys: ['deck', 'period', 'bo', 'queue'] },
  limited: { storage: 'acl-limited-filter', keys: ['set', 'period', 'bo'] },
  brawl: { storage: 'acl-brawl-filter', keys: ['variant', 'commander', 'deck', 'period', 'queue'] },
  decks: { storage: 'acl-decks-filter', keys: ['period', 'bo'] },
} as const satisfies Record<string, FilterScope>

const isString = (v: unknown): v is string => typeof v === 'string'

export interface PageFilter {
  filter: GameFilter
  set: (patch: Partial<GameFilter>) => void
  /** Back to the defaults. */
  reset: () => void
  /** This page's query string (`?…` or '') with the filter, `patch` applied: for links that stay on the page. */
  search: (patch?: Partial<GameFilter>) => string
}

/**
 * The filter lives in the URL (?bo=&period=&deck=…), as in the live app, so a view can be shared and
 * survives tab switches. It is also kept for the session: arriving at the page without a filter in
 * the URL brings back the last one. A URL with its own filter wins and becomes the remembered one.
 * Query parameters that aren't filters (a deck page's `fmt`) are left alone.
 *
 * `deckIds`, `sets`, `commanderIds`: what this page can filter by (every deck unless given; any set or
 * commander unless given). A value outside them falls back to "all", and the URL is put right.
 */
export function usePageFilter(scope: FilterScope, opts: { deckIds?: readonly string[]; sets?: readonly string[]; commanderIds?: readonly string[] } = {}): PageFilter {
  const { keys } = scope
  const [params, setParams] = useSearchParams()
  const [saved, setSaved] = useSessionState(scope.storage, '', isString)
  const decks = useDecks()
  const owned = filterParams(keys)
  const inUrl = owned.some((k) => params.has(k))
  // Only on arrival: no filter in the URL brings back the remembered one. After that the URL alone is the
  // filter, so choosing the defaults (an empty URL) can't be mistaken for "restore the last one".
  const [restoring, setRestoring] = useState(() => !inUrl && saved !== '')
  const read = filterFromQuery(restoring ? new URLSearchParams(saved) : params, keys)
  // A deck that isn't here any more (demo/own data switch, deleted in Arena, not played in this format) would filter to nothing.
  const known = (id: string) => (opts.deckIds ? opts.deckIds.includes(id) : decks.some((d) => d.id === id))
  const badDeck = read.deckId !== 'all' && !known(read.deckId)
  // The same for a set or a commander the page doesn't have (an old or hand-edited link).
  const badSet = read.set !== 'all' && opts.sets !== undefined && !opts.sets.includes(read.set)
  const badCommander = read.commander !== 'all' && opts.commanderIds !== undefined && !opts.commanderIds.includes(read.commander)
  const stale = badDeck || badSet || badCommander
  const filter = stale ? { ...read, ...(badDeck && { deckId: 'all' }), ...(badSet && { set: 'all' }), ...(badCommander && { commander: 'all' }) } : read
  const query = filterToQuery(filter, keys)

  /** The page's query with `f` as its filter; parameters the filter doesn't own stay. */
  const compose = (f: GameFilter) => {
    const next = new URLSearchParams(params)
    for (const k of owned) next.delete(k)
    new URLSearchParams(filterToQuery(f, keys)).forEach((v, k) => next.set(k, v))
    return next
  }
  const composed = compose(filter).toString()

  useEffect(() => {
    if (restoring) {
      // Wait until the URL really carries the restored filter, so a render in between can't save the defaults.
      if (filterToQuery(filterFromQuery(params, keys), keys) === query) setRestoring(false)
      else setParams(new URLSearchParams(composed), { replace: true })
      return
    }
    if (stale) setParams(new URLSearchParams(composed), { replace: true })
    if (query !== saved) setSaved(query)
  }, [restoring, params, keys, stale, query, composed, saved, setSaved, setParams])

  const set = (patch: Partial<GameFilter>) => setParams(compose({ ...filter, ...patch }), { replace: true })
  const reset = () => setParams(compose(clearFilters(filter, keys)), { replace: true })
  const search = (patch: Partial<GameFilter> = {}) => {
    const q = compose({ ...filter, ...patch }).toString()
    return q ? `?${q}` : ''
  }
  return { filter, set, reset, search }
}

/** Analysis's filter: `[filter, set, reset]`. */
export function useFilter(): [GameFilter, (patch: Partial<GameFilter>) => void, () => void] {
  const { filter, set, reset } = usePageFilter(FILTER_SCOPES.analysis)
  return [filter, set, reset]
}

/**
 * A page's games under its filter, and what its menus offer, worked out once per change: of the
 * games, the decks, the runs or commanders, the filter, or the local day (the periods move with it).
 * `menus`: only the menus the page shows are built.
 */
export function useFiltered(games: readonly MatchResult[], filter: GameFilter, decks: readonly Deck[], menus: readonly FilterKey[], extra: { runs?: readonly LimitedRun[]; commanders?: readonly Commander[] } = {}): { games: MatchResult[]; options: FilterOptions } {
  const key = filterToQuery(filter)
  const today = dayKey(nowMs())
  const { runs, commanders } = extra
  return useMemo(() => {
    const f = filterFromQuery(new URLSearchParams(key))
    const ctx = { runs, commanders }
    return { games: applyFilter(games, f, decks, ctx), options: filterOptions(games, f, decks, ctx, menus) }
    // `today` is a dependency on purpose: a new day moves "This month" and "Last 30 days".
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [games, key, decks, runs, commanders, menus, today])
}
