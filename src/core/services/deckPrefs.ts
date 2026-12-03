import { Listeners } from './listeners'

/**
 * What the player decided about a deck's suggestions (the live app keeps these on the deck's
 * document: `keepCards`, `dismissedSwaps`): cards marked Keep are never suggested as cuts, and
 * dismissed swaps stay away. Kept apart from the deck itself, which every Sync rewrites from Arena.
 */
export interface DeckPrefs {
  /** Card names, sorted. */
  keep: readonly string[]
  /** Swap keys (`swapKey`), sorted. */
  dismissed: readonly string[]
}

export interface DeckPrefsStore {
  /** The same object until that deck's choices change. */
  get(deckId: string): DeckPrefs
  setKeep(deckId: string, card: string, on: boolean): void
  setDismissed(deckId: string, keys: Iterable<string>): void
  /** Forgets everything (Delete my data). */
  clear(): void
  /** Forgets the choices of decks not in `deckIds` (decks that no longer exist). */
  prune(deckIds: Iterable<string>): void
  subscribe(fn: () => void): () => void
}

const NONE: DeckPrefs = { keep: [], dismissed: [] }
export const DECK_PREFS_KEY = 'acl-deck-prefs-v1'

/** In memory (tests and demo data). */
export class MemoryDeckPrefsStore implements DeckPrefsStore {
  protected decks: Record<string, DeckPrefs> = {}
  private listeners = new Listeners()
  get = (deckId: string) => this.decks[deckId] ?? NONE
  subscribe = (fn: () => void) => this.listeners.subscribe(fn)

  setKeep(deckId: string, card: string, on: boolean) {
    const cur = this.get(deckId)
    const keep = new Set(cur.keep)
    if (on) keep.add(card)
    else keep.delete(card)
    this.put(deckId, { ...cur, keep: [...keep].sort() })
  }
  setDismissed(deckId: string, keys: Iterable<string>) {
    this.put(deckId, { ...this.get(deckId), dismissed: [...new Set(keys)].sort() })
  }
  clear() {
    this.decks = {}
    this.save()
    this.listeners.notify()
  }
  prune(deckIds: Iterable<string>) {
    const keep = new Set(deckIds)
    const gone = Object.keys(this.decks).filter((id) => !keep.has(id))
    if (!gone.length) return
    const next = { ...this.decks }
    for (const id of gone) delete next[id]
    this.decks = next
    this.save()
    this.listeners.notify()
  }
  private put(deckId: string, prefs: DeckPrefs) {
    const next = { ...this.decks }
    if (prefs.keep.length || prefs.dismissed.length) next[deckId] = prefs
    else delete next[deckId]
    this.decks = next
    this.save()
    this.listeners.notify()
  }
  protected save() {}
}

type KeyValue = Pick<Storage, 'getItem' | 'setItem'>
const strings = (v: unknown): string[] => (Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : [])

/** In localStorage (one key). Storage may be missing or throw; choices then last for the visit. */
export class LocalDeckPrefsStore extends MemoryDeckPrefsStore {
  private readonly storage: KeyValue | undefined
  constructor(storage: KeyValue | undefined = typeof localStorage === 'undefined' ? undefined : localStorage) {
    super()
    this.storage = storage
    try {
      const raw = storage?.getItem(DECK_PREFS_KEY)
      const data = raw ? (JSON.parse(raw) as unknown) : null
      if (data && typeof data === 'object' && !Array.isArray(data)) {
        for (const [id, p] of Object.entries(data as Record<string, Partial<DeckPrefs> | null>)) {
          if (p && typeof p === 'object') this.decks[id] = { keep: strings(p.keep), dismissed: strings(p.dismissed) }
        }
      }
    } catch {
      /* unreadable: start empty */
    }
  }
  protected save() {
    try {
      this.storage?.setItem(DECK_PREFS_KEY, JSON.stringify(this.decks))
    } catch {
      /* not remembered past this visit; fine */
    }
  }
}

/** Demo data uses the memory store and the player's own data the saved one, so the two never mix. */
export class SwitchableDeckPrefsStore implements DeckPrefsStore {
  private readonly isDemo: () => boolean
  private readonly demo: DeckPrefsStore
  private readonly player: DeckPrefsStore
  private readonly onSwitch?: (fn: () => void) => () => void
  constructor(isDemo: () => boolean, demo: DeckPrefsStore, player: DeckPrefsStore, onSwitch?: (fn: () => void) => () => void) {
    this.isDemo = isDemo
    this.demo = demo
    this.player = player
    this.onSwitch = onSwitch
  }
  private get store() {
    return this.isDemo() ? this.demo : this.player
  }
  get = (deckId: string) => this.store.get(deckId)
  setKeep = (deckId: string, card: string, on: boolean) => this.store.setKeep(deckId, card, on)
  setDismissed = (deckId: string, keys: Iterable<string>) => this.store.setDismissed(deckId, keys)
  /** The player's choices (the demo's are never saved). */
  clear = () => this.player.clear()
  /** The player's saved choices only: demo decks are always there. */
  prune = (deckIds: Iterable<string>) => this.player.prune(deckIds)
  subscribe = (fn: () => void) => {
    const a = this.demo.subscribe(fn)
    const b = this.player.subscribe(fn)
    const c = this.onSwitch?.(fn)
    return () => { a(); b(); c?.() }
  }
}
