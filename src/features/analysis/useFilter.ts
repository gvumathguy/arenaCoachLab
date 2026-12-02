import { useEffect, useState } from 'react'
import { useSearchParams } from 'react-router'
import { clearFilters, filterFromQuery, filterParams, filterToQuery, type FilterKey, type GameFilter } from '../../core/analysis/filters'
import { useSessionState } from '../../hooks/useSessionState'
import { useServices } from '../../core/services/appServices'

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
 * `deckIds`: the decks this page can filter by (every deck unless given); a deck outside them falls
 * back to all decks.
 */
export function usePageFilter(scope: FilterScope, opts: { deckIds?: readonly string[] } = {}): PageFilter {
  const { keys } = scope
  const [params, setParams] = useSearchParams()
  const [saved, setSaved] = useSessionState(scope.storage, '', isString)
  const decks = useServices().decks.listDecks()
  const owned = filterParams(keys)
  const inUrl = owned.some((k) => params.has(k))
  // Only on arrival: no filter in the URL brings back the remembered one. After that the URL alone is the
  // filter, so choosing the defaults (an empty URL) can't be mistaken for "restore the last one".
  const [restoring, setRestoring] = useState(() => !inUrl && saved !== '')
  const read = filterFromQuery(restoring ? new URLSearchParams(saved) : params, keys)
  // A deck that isn't here any more (demo/own data switch, deleted in Arena, not played in this format) would filter to nothing.
  const known = (id: string) => (opts.deckIds ? opts.deckIds.includes(id) : decks.some((d) => d.id === id))
  const filter = read.deckId === 'all' || known(read.deckId) ? read : { ...read, deckId: 'all' }
  const query = filterToQuery(filter, keys)
  const stale = filter !== read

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
