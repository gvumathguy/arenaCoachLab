import { useEffect } from 'react'
import { useSearchParams } from 'react-router'
import { filterFromQuery, filterToQuery, type GameFilter } from '../../core/analysis/filters'
import { useSessionState } from '../../hooks/useSessionState'
import { useServices } from '../../core/services/appServices'

const KEYS = ['bo', 'period', 'deck', 'format']
const SAVED = 'acl-analysis-filter'
const isString = (v: unknown): v is string => typeof v === 'string'

/**
 * The filter lives in the URL (?bo=&period=&deck=&format=), so a view can be shared and survives tab switches.
 * It is also kept for the session: coming back to Analysis without a filter in the URL brings back the last one.
 * A URL with its own filter wins and becomes the remembered one.
 */
export function useFilter(): [GameFilter, (patch: Partial<GameFilter>) => void] {
  const [params, setParams] = useSearchParams()
  const [saved, setSaved] = useSessionState(SAVED, '', isString)
  const decks = useServices().decks.listDecks()
  const inUrl = KEYS.some((k) => params.has(k))
  // A shared link (filter in the URL) wins, and the effect below makes it the remembered filter.
  const read = filterFromQuery(inUrl ? params : new URLSearchParams(saved))
  // A deck that isn't here any more (demo/own data switch, deleted in Arena) would filter to nothing.
  const filter = read.deckId === 'all' || decks.some((d) => d.id === read.deckId) ? read : { ...read, deckId: 'all' }
  const query = filterToQuery(filter)

  const stale = filter !== read
  useEffect(() => {
    if (query !== saved) setSaved(query)
    // Put the remembered filter back in the URL, or drop a deck that's gone from it.
    if ((!inUrl && query) || (inUrl && stale)) setParams(new URLSearchParams(query), { replace: true })
  }, [inUrl, stale, query, saved, setSaved, setParams])

  const set = (patch: Partial<GameFilter>) => {
    const next = filterToQuery({ ...filter, ...patch })
    setSaved(next)
    setParams(new URLSearchParams(next), { replace: true })
  }
  return [filter, set]
}
