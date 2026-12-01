import type { CardRating, SetRatings } from '../draft/ratingsAggregate'
import { Listeners } from './listeners'

/** Card ratings per set (17Lands public data, built by scripts/build-ratings.mts). */
export interface RatingsService {
  /** Loaded ratings for a set, or undefined (not loaded, or none for that set). */
  get(set: string): SetRatings | undefined
  /** Loads a set's ratings once; resolves undefined when there are none. */
  load(set: string): Promise<SetRatings | undefined>
  version(): number
  subscribe(fn: () => void): () => void
}

/**
 * How good a card is, as score points for ranking (roughly −10 to +12):
 * win rate when drawn against the set's baseline (1 point per percentage
 * point); without win rates yet, average pick position (earlier is better).
 */
export function cardQuality(r: CardRating | undefined, baseline = 0.55): number {
  if (!r) return 0
  if (r.gih != null) return Math.max(-10, Math.min(12, (r.gih - baseline) * 100))
  if (r.ata != null) return Math.max(-7, Math.min(6, 7 - r.ata))
  return 0
}

/** Ratings files shipped with the app (public/data/ratings/{SET}.json). */
export class BundledRatingsService implements RatingsService {
  private sets = new Map<string, SetRatings | null>()
  private loading = new Map<string, Promise<SetRatings | undefined>>()
  private listeners = new Listeners()
  private v = 0
  private readonly base: string
  private readonly fetchFn: (url: string) => Promise<{ ok: boolean; json(): Promise<unknown> }>
  constructor(opts: { base?: string; fetch?: (url: string) => Promise<{ ok: boolean; json(): Promise<unknown> }> } = {}) {
    this.base = opts.base ?? './data/ratings/'
    this.fetchFn = opts.fetch ?? ((u) => fetch(u))
  }
  get = (set: string) => this.sets.get(set.toUpperCase()) ?? undefined
  version = () => this.v
  subscribe = (fn: () => void) => this.listeners.subscribe(fn)
  load(set: string): Promise<SetRatings | undefined> {
    const key = set.toUpperCase()
    if (this.sets.has(key)) return Promise.resolve(this.sets.get(key) ?? undefined)
    let p = this.loading.get(key)
    if (!p) {
      p = (async () => {
        try {
          const res = await this.fetchFn(`${this.base}${encodeURIComponent(key)}.json`)
          const data = res.ok ? ((await res.json()) as SetRatings) : null
          this.sets.set(key, data && data.cards ? data : null)
        } catch {
          this.sets.set(key, null)
        }
        this.v++
        this.listeners.notify()
        return this.sets.get(key) ?? undefined
      })()
      this.loading.set(key, p)
    }
    return p
  }
}

/** Ratings given up front (tests). */
export class InMemoryRatingsService implements RatingsService {
  private sets: Map<string, SetRatings>
  constructor(sets: SetRatings[] = []) {
    this.sets = new Map(sets.map((s) => [s.set.toUpperCase(), s]))
  }
  get = (set: string) => this.sets.get(set.toUpperCase())
  load = async (set: string) => this.get(set)
  version = () => 0
  subscribe = () => () => {}
}
