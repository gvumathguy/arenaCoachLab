import type { Bo, Format } from '../models'

/** What the Lab makes of an Arena event id (a simplified port of classifyEvent in game_format.dart). */
export interface EventInfo {
  format: Format
  bo: Bo
  ranked: boolean
  /** Draft, Sealed or Cube: a deck built for it is the player's own. */
  limitedPool: boolean
  /** Readable event name, never a raw id. */
  displayName: string
  /** Upper-case set code for Limited events (`DSK` from `PremierDraft_DSK_20240924`). */
  setCode?: string
}

const LIMITED_KINDS: [RegExp, string][] = [
  [/premierdraft/, 'Premier Draft'],
  [/quickdraft/, 'Quick Draft'],
  [/(traddraft|traditionaldraft)/, 'Traditional Draft'],
  [/(tradsealed|traditionalsealed)/, 'Traditional Sealed'],
  [/sealed/, 'Sealed'],
  [/cube/, 'Cube'],
  [/draft/, 'Draft'],
  [/jumpstart/, 'Jumpstart'],
]

/** The deck `Format` attribute Arena logs (`Explorer`, `TraditionalStandard`, `HistoricBrawl`, `Sealed`) as a Lab format. */
export function formatFromDeckFormat(deckFormat?: string | null): Format | null {
  if (!deckFormat) return null
  const d = deckFormat.toLowerCase().replace(/[^a-z0-9]/g, '')
  if (!d) return null
  if (d.includes('brawl')) return 'Brawl'
  if (/sealed|draft|limited|cube/.test(d)) return 'Limited'
  if (d.includes('explorer') || d.includes('pioneer')) return 'Pioneer'
  if (d.includes('historic') || d.includes('timeless') || d.includes('alchemy')) return 'Historic'
  if (d.includes('standard')) return 'Standard'
  return null
}

/** Bo from the GRE's `gameInfo.matchWinCondition`; undefined when it's missing or unknown. */
export function boFromWinCondition(winCondition?: string | null): Bo | undefined {
  if (!winCondition) return undefined
  if (/Best\d+of\d+/i.test(winCondition)) return /Best1of1/i.test(winCondition) ? 'Bo1' : 'Bo3'
  if (/SingleElimination/i.test(winCondition)) return 'Bo1'
  return undefined
}

/**
 * `bo`, when given (from the GRE's matchWinCondition), decides Bo; else the event id
 * and the number of games played say.
 */
export function classifyEvent(eventId?: string | null, opts: { deckFormat?: string | null; gamesInMatch?: number; bo?: Bo } = {}): EventInfo {
  const id = (eventId ?? '').trim()
  const lower = id.toLowerCase()
  const fromDeck = formatFromDeckFormat(opts.deckFormat)
  const bo3 = opts.bo ? opts.bo === 'Bo3' : /traditional|^trad|_trad|bo3|bestof3/.test(lower) || (opts.gamesInMatch ?? 1) > 1
  const bo: Bo = bo3 ? 'Bo3' : 'Bo1'
  const ranked = lower.includes('ladder') || (lower.includes('ranked') && !lower.includes('unranked'))
  const suffix = bo3 ? ' · Bo3' : ''

  for (const [re, label] of LIMITED_KINDS) {
    if (re.test(lower) && !lower.includes('brawl')) {
      const set = id.split('_').find((t, i) => i > 0 && /^[A-Za-z0-9]{3,4}$/.test(t) && !/^\d+$/.test(t))
      return {
        format: 'Limited',
        bo,
        ranked: label === 'Premier Draft' || label.startsWith('Traditional'),
        limitedPool: !label.startsWith('Jumpstart'),
        displayName: set ? `${label} · ${set.toUpperCase()}` : label,
        setCode: set?.toUpperCase(),
      }
    }
  }
  if (lower.includes('brawl')) return { format: 'Brawl', bo: 'Bo1', ranked, limitedPool: false, displayName: ranked ? 'Competitive Brawl' : 'Brawl' }
  const named: [RegExp, Format, string][] = [
    [/explorer|pioneer/, 'Pioneer', 'Pioneer'],
    [/historic/, 'Historic', 'Historic'],
    [/timeless/, 'Historic', 'Timeless'],
    [/alchemy/, 'Historic', 'Alchemy'],
  ]
  for (const [re, format, label] of named) {
    if (re.test(lower)) return { format, bo, ranked, limitedPool: false, displayName: `${ranked ? 'Ranked ' : ''}${label}${suffix}` }
  }
  if (lower.startsWith('directgame')) {
    const f = fromDeck ?? 'Standard'
    return { format: f, bo, ranked: false, limitedPool: false, displayName: `Direct Challenge (${f})${suffix}` }
  }
  const f = fromDeck ?? 'Standard'
  if (!id) return { format: f, bo, ranked: false, limitedPool: false, displayName: fromDeck ? `${f}${suffix}` : 'Unknown event' }
  const tokens = lower.split('_')
  const generic = tokens.includes('ladder') || tokens.includes('play') || lower.startsWith('constructed') || lower.includes('bestof') || lower.startsWith('traditional_')
  if (generic) return { format: f, bo, ranked, limitedPool: false, displayName: `${ranked ? 'Ranked ' : ''}${f}${suffix}` }
  return { format: f, bo, ranked, limitedPool: false, displayName: cleanEventName(id) }
}

/** `Midweek_Magic_Artisan_20250101` → `Midweek Magic Artisan`. */
export function cleanEventName(id: string): string {
  return (
    id
      .split('_')
      .filter((t) => !/^\d{6,}$/.test(t))
      .join(' ')
      .replace(/([a-z])([A-Z])/g, '$1 $2')
      .replace(/\s+/g, ' ')
      .trim() || 'Event'
  )
}
