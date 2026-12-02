import type { Bo, BrawlVariant, Format } from '../models'

/** What the Lab makes of an Arena event id (a simplified port of classifyEvent in game_format.dart). */
export interface EventInfo {
  format: Format
  bo: Bo
  ranked: boolean
  /** Draft, Sealed or Cube: a deck built for it is the player's own. */
  limitedPool: boolean
  /** Readable event name, never a raw id. */
  displayName: string
  /** Limited events: how it is played (`Premier Draft`, `Traditional Sealed`, `Cube`), without the set. */
  limitedKind?: string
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
  // `other`: the Lab's own name for the group (a deck's saved format comes back through here).
  if (d === 'other' || OTHER_CONSTRUCTED.some((k) => d.includes(k))) return 'Other'
  if (d.includes('explorer') || d.includes('pioneer')) return 'Pioneer'
  if (d.includes('timeless')) return 'Timeless'
  if (d.includes('historic')) return 'Historic'
  if (d.includes('standard')) return 'Standard'
  return null
}

/**
 * Constructed formats with no tab of their own: they share Other, as in the live app
 * (game_format.dart: Alchemy and `otherConstructed`). Checked before Historic and Pioneer,
 * so `HistoricPauper` is Other.
 */
const OTHER_CONSTRUCTED = ['alchemy', 'pauper', 'artisan', 'gladiator', 'singleton', 'momir', 'cascade', 'nocardlimit', 'allzeroes']

/** Constructed formats an event id can spell out, most specific first. */
const NAMED: [RegExp, Format, string | null][] = [
  [/alchemy/, 'Other', 'Alchemy'],
  [new RegExp(OTHER_CONSTRUCTED.join('|')), 'Other', null],
  [/explorer|pioneer/, 'Pioneer', 'Pioneer'],
  [/timeless/, 'Timeless', 'Timeless'],
  [/historic/, 'Historic', 'Historic'],
]

/**
 * The constructed format an event id names (`Timeless_Ladder`, `Alchemy_Play`), or null for a
 * generic queue (`Ladder`, `Play`), Brawl and Limited. Re-files games saved before Timeless
 * and Other were formats here.
 */
export function namedConstructedFormat(eventId?: string | null): Format | null {
  const lower = (eventId ?? '').toLowerCase()
  if (!lower || lower.includes('brawl') || LIMITED_KINDS.some(([re]) => re.test(lower))) return null
  return NAMED.find(([re]) => re.test(lower))?.[1] ?? null
}

/**
 * A Brawl game's variant, as the live app tells them apart (game_format.dart): the ranked
 * ladder is Competitive Brawl; else the deck's Arena format when it names one, else the
 * queue (`Play_Brawl` is Standard Brawl; Historic, challenge and Direct Challenge queues are
 * the 100-card Historic Brawl). A list over 60 cards is never Standard Brawl. `deckFormat`
 * also reads the old app's labels (`Historic Brawl`).
 */
export function brawlVariantOf(eventId?: string | null, opts: { deckFormat?: string | null; deckSize?: number } = {}): BrawlVariant {
  const norm = (x?: string | null) => (x ?? '').toLowerCase().replace(/[^a-z0-9]/g, '')
  const lower = (eventId ?? '').toLowerCase()
  const d = norm(opts.deckFormat)
  const deckSays = d.includes('brawl')
  const ranked = lower.includes('ladder') || (lower.includes('ranked') && !lower.includes('unranked'))
  if (ranked || (deckSays && /ranked|ladder|competitive/.test(d))) return 'Competitive Brawl'
  const fromName = (n: string): BrawlVariant =>
    !n.includes('standardbrawl') && ['historic', '100card', 'allowlist', 'challenge', 'directgame', 'cascade', 'artisan'].some((k) => n.includes(k)) ? 'Historic Brawl' : 'Standard Brawl'
  const v = fromName(deckSays ? d : norm(lower))
  return v === 'Standard Brawl' && (opts.deckSize ?? 0) > 61 ? 'Historic Brawl' : v
}

/** Bo from the GRE's `gameInfo.matchWinCondition`: only a 2-of-3 is Bo3; undefined when it's missing or unknown. */
export function boFromWinCondition(winCondition?: string | null): Bo | undefined {
  if (!winCondition) return undefined
  if (/Best2of3/i.test(winCondition)) return 'Bo3'
  if (/SingleElimination|Best1of1/i.test(winCondition)) return 'Bo1'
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
        limitedKind: label,
        setCode: set?.toUpperCase(),
      }
    }
  }
  if (lower.includes('brawl')) return { format: 'Brawl', bo: 'Bo1', ranked, limitedPool: false, displayName: ranked ? 'Competitive Brawl' : 'Brawl' }
  for (const [re, format, label] of NAMED) {
    // An event with no short name of its own (Pauper, Gladiator, a Midweek Magic) keeps its cleaned-up id.
    if (re.test(lower)) return { format, bo, ranked, limitedPool: false, displayName: label ? `${ranked ? 'Ranked ' : ''}${label}${suffix}` : cleanEventName(id) }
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
