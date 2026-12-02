import type { ArchetypeIndex } from '../analysis/archetypes'
import { Listeners } from './listeners'

/** Deck archetype names per format (MTGTop8, built by scripts/build-archetypes.mts). */
export interface ArchetypeService {
  /** The loaded list, or undefined (not loaded yet, or none). */
  get(): ArchetypeIndex | undefined
  /** Loads the list once; resolves undefined when there is none. */
  load(): Promise<ArchetypeIndex | undefined>
  version(): number
  subscribe(fn: () => void): () => void
}

type Fetch = (url: string) => Promise<{ ok: boolean; json(): Promise<unknown> }>

/** The list shipped with the app (public/data/archetypes.json). */
export class BundledArchetypeService implements ArchetypeService {
  private data: ArchetypeIndex | undefined
  private loading: Promise<ArchetypeIndex | undefined> | undefined
  private listeners = new Listeners()
  private v = 0
  private readonly url: string
  private readonly fetchFn: Fetch
  constructor(opts: { url?: string; fetch?: Fetch } = {}) {
    this.url = opts.url ?? './data/archetypes.json'
    this.fetchFn = opts.fetch ?? ((u) => fetch(u))
  }
  get = () => this.data
  version = () => this.v
  subscribe = (fn: () => void) => this.listeners.subscribe(fn)
  load = (): Promise<ArchetypeIndex | undefined> => {
    this.loading ??= (async () => {
      try {
        const res = await this.fetchFn(this.url)
        const json = res.ok ? ((await res.json()) as ArchetypeIndex) : undefined
        this.data = json && typeof json.formats === 'object' ? json : undefined
      } catch {
        this.data = undefined
      }
      this.v++
      this.listeners.notify()
      return this.data
    })()
    return this.loading
  }
}

/** A list given up front (tests). */
export class InMemoryArchetypeService implements ArchetypeService {
  private readonly data: ArchetypeIndex | undefined
  constructor(data?: ArchetypeIndex) { this.data = data }
  get = () => this.data
  load = async () => this.data
  version = () => 0
  subscribe = () => () => {}
}
