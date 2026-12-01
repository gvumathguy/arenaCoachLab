import { useSearchParams } from 'react-router'
import { DEFAULT_FILTER, type GameFilter } from '../../core/analysis/filters'

const BO = ['all', 'Bo1', 'Bo3'] as const
const PERIOD = ['all', '90d', '30d', '7d'] as const

/** The filter lives in the URL (?bo=&period=&deck=&format=), so a view can be shared and survives tab switches. */
export function useFilter(): [GameFilter, (patch: Partial<GameFilter>) => void] {
  const [params, setParams] = useSearchParams()
  const pick = <T extends string>(key: string, ok: readonly T[], dflt: T): T => {
    const v = params.get(key) as T | null
    return v && ok.includes(v) ? v : dflt
  }
  const filter: GameFilter = {
    bo: pick('bo', BO, 'all'),
    period: pick('period', PERIOD, 'all'),
    deckId: params.get('deck') ?? 'all',
    format: (params.get('format') as GameFilter['format']) ?? 'all',
  }
  const set = (patch: Partial<GameFilter>) => {
    const next = { ...filter, ...patch }
    const out = new URLSearchParams()
    if (next.bo !== DEFAULT_FILTER.bo) out.set('bo', next.bo)
    if (next.period !== DEFAULT_FILTER.period) out.set('period', next.period)
    if (next.deckId !== 'all') out.set('deck', next.deckId)
    if (next.format !== 'all') out.set('format', next.format)
    setParams(out, { replace: true })
  }
  return [filter, set]
}
