import { useEffect, useState } from 'react'
import { useSearchParams } from 'react-router'
import { filterFromQuery, filterToQuery, type GameFilter } from '../../core/analysis/filters'
import { useSessionState } from '../../hooks/useSessionState'
import { useServices } from '../../core/services/appServices'

const KEYS = ['bo', 'period', 'deck', 'format']
const SAVED = 'acl-analysis-filter'
const isString = (v: unknown): v is string => typeof v === 'string'

/**
 * The filter lives in the URL (?bo=&period=&deck=&format=), so a view can be shared and survives tab switches.
 * It is also kept for the session: arriving at Analysis without a filter in the URL brings back the last one.
 * A URL with its own filter wins and becomes the remembered one. The third value resets to the defaults.
 */
export function useFilter(): [GameFilter, (patch: Partial<GameFilter>) => void, () => void] {
  const [params, setParams] = useSearchParams()
  const [saved, setSaved] = useSessionState(SAVED, '', isString)
  const decks = useServices().decks.listDecks()
  const inUrl = KEYS.some((k) => params.has(k))
  // Only on arrival: no filter in the URL brings back the remembered one. After that the URL alone is the
  // filter, so choosing the defaults (an empty URL) can't be mistaken for "restore the last one".
  const [restoring, setRestoring] = useState(() => !inUrl && saved !== '')
  const read = filterFromQuery(restoring ? new URLSearchParams(saved) : params)
  // A deck that isn't here any more (demo/own data switch, deleted in Arena) would filter to nothing.
  const filter = read.deckId === 'all' || decks.some((d) => d.id === read.deckId) ? read : { ...read, deckId: 'all' }
  const query = filterToQuery(filter)
  const stale = filter !== read

  useEffect(() => {
    if (restoring) {
      // Wait until the URL really carries the restored filter, so a render in between can't save the defaults.
      if (filterToQuery(filterFromQuery(params)) === query) setRestoring(false)
      else setParams(new URLSearchParams(query), { replace: true })
      return
    }
    if (stale) setParams(new URLSearchParams(query), { replace: true })
    if (query !== saved) setSaved(query)
  }, [restoring, params, stale, query, saved, setSaved, setParams])

  const set = (patch: Partial<GameFilter>) => setParams(new URLSearchParams(filterToQuery({ ...filter, ...patch })), { replace: true })
  const reset = () => setParams(new URLSearchParams(), { replace: true })
  return [filter, set, reset]
}
