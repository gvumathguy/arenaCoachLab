import { lookupFacts, type CardFacts, type FactRow } from '../draft/cardFacts'
import type { SetInfo } from '../draft/setConfidence'
import { Listeners } from './listeners'

/**
 * What the overlay knows about cards and sets beyond the card list: each
 * card's Limited facts (rarity, removal and the like, stats) and the sets
 * Arena drafts with their names and release dates. Both ship with the app
 * (public/data/facts.json and sets.json, built from Scryfall by
 * scripts/build-facts.mts); nothing is fetched from outside while drafting.
 */
export interface CardFactsService {
  /** Loads both files once; never rejects. */
  load(): Promise<void>
  /** A card's facts by name; undefined when the file doesn't have it (or isn't loaded). */
  facts(name: string): CardFacts | undefined
  /** When the facts were built (YYYY-MM-DD); undefined when there are none. */
  builtAt(): string | undefined
  sets(): readonly SetInfo[]
  /** "Reality Fracture" for FRA; undefined when the list doesn't have the set. */
  setName(code: string): string | undefined
  version(): number
  subscribe(fn: () => void): () => void
}

type Fetch = (url: string) => Promise<{ ok: boolean; json(): Promise<unknown> }>

export class InMemoryCardFactsService implements CardFactsService {
  protected rows: Record<string, FactRow> = {}
  protected built: string | undefined
  protected list: SetInfo[] = []
  protected listeners = new Listeners()
  protected v = 0
  constructor(o: { cards?: Record<string, FactRow>; builtAt?: string; sets?: SetInfo[] } = {}) {
    this.rows = o.cards ?? {}
    this.built = o.builtAt ?? (o.cards ? '2026-12-02' : undefined)
    this.list = o.sets ?? []
  }
  load = (): Promise<void> => Promise.resolve()
  facts = (name: string) => lookupFacts(this.rows, name)
  builtAt = () => this.built
  sets = () => this.list
  setName = (code: string) => this.list.find((s) => s.code === code.toUpperCase())?.name
  version = () => this.v
  subscribe = (fn: () => void) => this.listeners.subscribe(fn)
}

/** The files shipped with the app, loaded on first use. */
export class BundledCardFactsService extends InMemoryCardFactsService {
  private loading: Promise<void> | null = null
  private readonly base: string
  private readonly fetchFn: Fetch
  constructor(opts: { base?: string; fetch?: Fetch } = {}) {
    super()
    this.base = opts.base ?? './data/'
    this.fetchFn = opts.fetch ?? ((u) => fetch(u))
  }
  load = (): Promise<void> => {
    this.loading ??= this.read()
    return this.loading
  }
  private async file<T>(name: string): Promise<T | null> {
    try {
      const res = await this.fetchFn(`${this.base}${name}`)
      return res.ok ? ((await res.json()) as T) : null
    } catch {
      return null
    }
  }
  private async read() {
    const [facts, sets] = await Promise.all([this.file<{ builtAt?: string; cards?: Record<string, FactRow> }>('facts.json'), this.file<{ sets?: SetInfo[] }>('sets.json')])
    if (facts?.cards && typeof facts.cards === 'object') {
      this.rows = facts.cards
      this.built = typeof facts.builtAt === 'string' ? facts.builtAt : undefined
    }
    if (Array.isArray(sets?.sets)) this.list = sets.sets.filter((s) => s && typeof s.code === 'string' && typeof s.name === 'string')
    this.v++
    this.listeners.notify()
  }
}
