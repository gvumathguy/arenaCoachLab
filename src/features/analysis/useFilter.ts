import { useEffect } from 'react'
import { useSearchParams } from 'react-router'
import { filterFromQuery, filterToQuery, type GameFilter } from '../../core/analysis/filters'
import { useSessionState } from '../../hooks/useSessionState'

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
  const inUrl = KEYS.some((k) => params.has(k))
  const filter = filterFromQuery(inUrl ? params : new URLSearchParams(saved))
  const query = filterToQuery(filter)

  useEffect(() => {
    if (inUrl) {
      if (query !== saved) setSaved(query)
    } else if (query) {
      setParams(new URLSearchParams(query), { replace: true })
    }
  }, [inUrl, query, saved, setSaved, setParams])

  const set = (patch: Partial<GameFilter>) => {
    const next = filterToQuery({ ...filter, ...patch })
    setSaved(next)
    setParams(new URLSearchParams(next), { replace: true })
  }
  return [filter, set]
}
