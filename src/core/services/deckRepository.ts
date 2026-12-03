import type { Commander, Deck, DeckSnapshot, LimitedRun, MatchResult, RankInfo } from '../models'
import { PRODUCTION } from '../build'
import { buildCommanders } from '../brawl/commanders'
import { buildRuns } from '../limited/runs'
import { namedConstructedFormat } from '../log/eventFormat'
import { listChange } from '../log/toLab'
import { mergeRanks, migrateRanks } from '../ranks'
import { Listeners } from './listeners'
import { hasInlineDetail, packGames, unpackGames, type SavedMatch } from './savedGames'

export type DataSource = 'demo' | 'player'

export interface DeckRepository {
  listDecks(): Deck[]
  getDeck(id: string): Deck | undefined
  matchesFor(deckId: string): MatchResult[]
  allMatches(): MatchResult[]
  addMatches(matches: MatchResult[]): void
  /** The games of one match (one game for Bo1), in order; [] when unknown. */
  getMatch(matchId: string): MatchResult[]
  listRuns(): LimitedRun[]
  getRun(id: string): LimitedRun | undefined
  listCommanders(): Commander[]
  getCommander(id: string): Commander | undefined
  ranks(): RankInfo[]
  /** Back to the starting data (Settings → Reset). */
  reset(): void
  /** Which data is showing (only a repository that holds both). */
  source?(): DataSource
  setSource?(src: DataSource): void
  /** Merges an import (a Sync or a restored backup) into the player's data. Returns games added. */
  importData?(data: ImportData): number
  /** Live data: called after any change. Returns an unsubscribe function. */
  subscribe(fn: () => void): () => void
  /** With the backend on: how the player's account data stands (the same object until it changes). */
  cloud?(): CloudStatus
  /** Reads the account again after a failed read. */
  retryCloud?(): void
  /** Saves the offered games (`cloud().offer`) to the account. */
  acceptLocalOffer?(): Promise<void>
  /** Leaves the offered games where they are; they are not offered again. */
  declineLocalOffer?(): void
  /** False when a Sync has nowhere to save (the backend is on and nobody is signed in). */
  canSync?(): boolean
}

/** off: signed out; loading: reading the account; ready; error: the last read or save failed. */
export type CloudState = 'off' | 'loading' | 'ready' | 'error'

/** Games left in this browser from before accounts, which the player may add to their account. */
export interface LocalOffer {
  /** The Arena account they were synced from ("Name#12345"). */
  playerName?: string
  playerId: string
  games: number
}

export interface CloudStatus {
  state: CloudState
  /** Why the last read or save failed. */
  error: string | null
  offer: LocalOffer | null
}

/** What a Sync (or a restored backup) brings in. */
export interface ImportData {
  decks: Deck[]
  matches: MatchResult[]
  ranks?: RankInfo[]
  /** Every deck the account has now (Arena's login list and since); Arena decks not in it were deleted. */
  allDeckIds?: string[]
  /** Decks deleted in Arena during the log. */
  deletedDeckIds?: string[]
  /** Turn-by-turn replays by game id (saved apart from the games: they're big). */
  replays?: Record<string, import('../log/gameLog').GameReplay>
  /** A Sync from the Arena log: when, from where and whose account (saved with the games when the backend is on). */
  sync?: import('./backend/liveShape').SyncMeta
}

/** Arena decks the import shows are gone: deleted in the log, or missing from a full deck list. */
export function goneFromArena(deck: Deck, data: ImportData): boolean {
  if (deck.source !== 'arena') return false
  if (data.deletedDeckIds?.includes(deck.id)) return true
  return !!data.allDeckIds && !data.allDeckIds.includes(deck.id)
}

/** A repository a Sync can write a whole import into. */
export interface ImportTarget {
  /** The last change could not be saved (this browser's storage is full or blocked): it shows for this visit only. */
  saveFailed?(): boolean
  /** Merges decks (by id) and games (by id; existing games kept) and replaces ranks when given. Returns games added. */
  importData(data: ImportData): number
}

type Extras = { runs: LimitedRun[]; commanders: Commander[]; ranks: RankInfo[] }

export class InMemoryDeckRepository implements DeckRepository, ImportTarget {
  protected decks: Deck[]
  protected matches: MatchResult[]
  protected listeners = new Listeners()
  protected extras: Extras

  private readonly initial: { decks: Deck[]; matches: MatchResult[]; extras: Extras }

  constructor(decks: Deck[], matches: MatchResult[], extras: Partial<Extras> = {}) {
    this.decks = [...decks]
    this.matches = [...matches]
    this.extras = { runs: extras.runs ?? [], commanders: extras.commanders ?? [], ranks: extras.ranks ?? [] }
    this.initial = { decks: [...decks], matches: [...matches], extras: { ...this.extras } }
  }

  getMatch = (matchId: string) =>
    this.matches.filter((m) => (m.matchId ?? m.id) === matchId).sort((a, b) => (a.gameNo ?? 1) - (b.gameNo ?? 1))
  listRuns = () => this.runs()
  getRun = (id: string) => this.runs().find((r) => r.id === id)
  listCommanders = () => this.commanders()
  getCommander = (id: string) => this.commanders().find((c) => c.id === id)
  ranks = () => this.extras.ranks

  reset() {
    this.decks = [...this.initial.decks]
    this.matches = [...this.initial.matches]
    this.extras = { ...this.initial.extras }
    this.changed()
  }

  listDecks = () => this.decks
  getDeck = (id: string) => this.decks.find((d) => d.id === id)
  matchesFor = (deckId: string) => this.matches.filter((m) => m.deckId === deckId)
  allMatches = () => this.matches

  addMatches(matches: MatchResult[]): void {
    if (matches.length === 0) return
    // New array so React's useSyncExternalStore sees a change.
    this.matches = [...this.matches, ...matches]
    this.changed()
  }

  importData(data: ImportData): number {
    const byId = new Map(this.decks.map((d) => [d.id, d]))
    for (const d of data.decks) {
      const old = byId.get(d.id)
      if (!old) {
        byId.set(d.id, d)
        continue
      }
      const change = old.cards.length && d.cards.length ? listChange(old.cards, d.cards) : { added: [], removed: [] }
      const history = change.added.length || change.removed.length ? [{ at: d.updatedAt ?? new Date().toISOString(), ...change }, ...(old.history ?? [])].slice(0, 20) : old.history
      // Arena is the source of truth: name, format and list come from the log every Sync.
      byId.set(d.id, { ...d, history })
    }
    // A deck deleted in Arena leaves Decks; its games stay in the record.
    for (const [id, d] of byId) {
      if (goneFromArena(d, data)) byId.set(id, { ...d, hidden: true, deletedInArena: true })
      // Back only when Arena's list shows it again (a log without a login list proves nothing).
      else if (d.deletedInArena && data.allDeckIds?.includes(id)) byId.set(id, { ...d, hidden: undefined, deletedInArena: undefined })
    }
    // One record per game id. The log is the source of truth: a game from it replaces the saved copy
    // whenever it has at least as much turn-by-turn detail (an older build saved some games empty).
    const known = new Set(this.matches.map((m) => m.id))
    const games = new Map<string, MatchResult>()
    for (const m of this.matches) {
      const old = games.get(m.id)
      if (!old || detail(m) > detail(old)) games.set(m.id, m)
    }
    for (const m of data.matches) {
      const old = games.get(m.id)
      if (!old || detail(m) >= detail(old)) games.set(m.id, m)
    }
    const added = new Set(data.matches.map((m) => m.id).filter((id) => !known.has(id))).size
    this.decks = [...byId.values()]
    this.matches = [...games.values()].sort((a, b) => a.playedAt.localeCompare(b.playedAt))
    // Ranks build a history (one per ladder and season), so last season's final rank stays known.
    if (data.ranks?.length) this.extras = { ...this.extras, ranks: mergeRanks(this.extras.ranks, data.ranks) }
    this.changed()
    return added
  }

  subscribe = (fn: () => void) => this.listeners.subscribe(fn)

  /** Limited runs: the ones given (demo data). The player's repository works its own out from the games. */
  protected runs(): LimitedRun[] {
    return this.extras.runs
  }

  /** Brawl commanders: the ones given (demo data). */
  protected commanders(): Commander[] {
    return this.extras.commanders
  }

  protected changed() {
    this.listeners.notify()
  }
}

/** How much turn-by-turn detail a game record has (your turns counted). */
export const detail = (m: MatchResult) => m.timeline?.life.length ?? (m.turns > 0 ? m.turns : -1)

export const PLAYER_DATA_KEY = 'acl-player-data-v1'
const KEY = PLAYER_DATA_KEY

type Saved = { decks: Deck[]; matches: MatchResult[]; ranks: RankInfo[] }
/**
 * Saved data from older builds, brought up to date. Only formats change; nothing is dropped,
 * and running it again changes nothing more.
 * - The Explorer format is now called Pioneer.
 * - Timeless and Other used to sit under Historic. A game goes where its event id says
 *   (`Timeless_Ladder`); a Historic game on a queue that names no format (Ladder, Play, a
 *   Direct Challenge) goes by its deck, once the deck is known as Timeless or Other (the
 *   Sync after this build rewrites the deck from Arena). A deck still saved as Historic
 *   moves when every game of it is filed under one of the two, so the Historic page
 *   doesn't keep it with no games.
 */
export function migrate(data: Saved): Saved {
  const fmt = <T extends { format: string }>(x: T): T => (x.format === 'Explorer' ? { ...x, format: 'Pioneer' } : x)
  const moved = (f?: string): f is 'Timeless' | 'Other' => f === 'Timeless' || f === 'Other'
  const saved = (data.decks ?? []).map(fmt)
  const savedFormat = new Map(saved.map((d) => [d.id, d.format]))
  const matches = (data.matches ?? []).map((m): MatchResult => {
    if (!m.format || m.format === 'Limited' || m.format === 'Brawl') return m
    const named = namedConstructedFormat(m.eventId)
    const deck = savedFormat.get(m.deckId)
    const f = named ?? (m.format === 'Historic' && moved(deck) ? deck : m.format)
    return f === m.format ? m : { ...m, format: f }
  })
  const filed = new Map<string, Set<string | undefined>>()
  for (const m of matches) filed.set(m.deckId, (filed.get(m.deckId) ?? new Set()).add(m.format))
  const decks = saved.map((d) => {
    const fs = [...(filed.get(d.id) ?? [])]
    return d.format === 'Historic' && fs.length === 1 && moved(fs[0]) ? { ...d, format: fs[0] } : d
  })
  return { ...data, decks, matches, ranks: migrateRanks(data.ranks ?? []) }
}

/** The player's own decks and games from their Arena log, kept in this browser (localStorage). */
export class PlayerDeckRepository extends InMemoryDeckRepository {
  private failed = false

  constructor(saved: Saved & { inline?: boolean } = PlayerDeckRepository.read()) {
    super(saved.decks, saved.matches, { ranks: saved.ranks })
    // Saved by the build that kept each match's list inline: write it again in the compact form.
    if (saved.inline) this.save()
  }

  /** The saved data as the app reads it. `inline`: some record still holds its list or casts in the old, larger form. */
  static read(key: string = KEY): Saved & { inline?: boolean } {
    try {
      const raw = localStorage.getItem(key)
      if (raw) {
        const data = JSON.parse(raw) as { decks: Deck[]; matches: SavedMatch[]; ranks: RankInfo[]; lists?: Record<string, DeckSnapshot> }
        return { ...migrate({ decks: data.decks, matches: unpackGames(data), ranks: data.ranks }), inline: hasInlineDetail(data.matches) }
      }
    } catch {
      /* nothing saved */
    }
    return { decks: [], matches: [], ranks: [] }
  }

  /** The last write to this browser's storage failed (full or blocked). A method, so a repository whose real store is elsewhere can say otherwise. */
  saveFailed(): boolean {
    return this.failed
  }

  /** Writes everything (one record; a move to IndexedDB would replace only this and `read`). */
  private save() {
    const key = this.storageKey()
    if (!key) return
    try {
      localStorage.setItem(key, JSON.stringify({ decks: this.decks, ...packGames(this.matches), ranks: this.extras.ranks }))
      this.failed = false
    } catch {
      // Storage full or blocked: what changed is kept for this visit only, and Sync says so.
      this.failed = true
    }
  }

  hasData = () => this.decks.length > 0 || this.matches.length > 0

  // Runs and commanders are never saved: they are worked out from the games and decks, once per change
  // (the same list until then, so screens reading them through a store hook don't loop).
  private derived?: { decks: Deck[]; matches: MatchResult[]; runs: LimitedRun[]; commanders: Commander[] }

  private derive() {
    if (this.derived?.decks !== this.decks || this.derived.matches !== this.matches) {
      this.derived = { decks: this.decks, matches: this.matches, runs: buildRuns(this.matches, this.getDeck), commanders: buildCommanders(this.decks, this.matches) }
    }
    return this.derived
  }

  protected runs() {
    return this.derive().runs
  }

  protected commanders() {
    return this.derive().commanders
  }

  /** Forgets every deck and game (Settings → Delete my data). */
  reset() {
    this.decks = []
    this.matches = []
    this.extras = { ...this.extras, ranks: [] }
    this.changed()
  }

  /** Where the copy in this browser is kept; null: nowhere (kept for this visit only). */
  protected storageKey(): string | null {
    return KEY
  }

  protected changed() {
    this.save()
    super.changed()
  }
}

const NO_CLOUD: CloudStatus = { state: 'off', error: null, offer: null }

/** Shows either the demo data or the player's own, and switches between them. */
export class SwitchableDeckRepository implements DeckRepository, ImportTarget {
  private listeners = new Listeners()
  private active: InMemoryDeckRepository
  private src: DataSource
  readonly demo: InMemoryDeckRepository
  readonly player: PlayerDeckRepository

  constructor(demo: InMemoryDeckRepository, player: PlayerDeckRepository, source?: DataSource) {
    this.demo = demo
    this.player = player
    // Production opens on the player's own games (owner's decision, 2026-12-03); the test site starts on demo until a log is synced.
    this.src = source ?? (PRODUCTION || player.hasData() ? 'player' : 'demo')
    this.active = this.src === 'player' ? player : demo
    demo.subscribe(() => this.src === 'demo' && this.listeners.notify())
    // The account's status (reading, failed, an offer) matters whichever data is showing.
    let status = this.cloud()
    player.subscribe(() => {
      const next = this.cloud()
      const changed = next !== status
      status = next
      if (this.src === 'player' || changed) this.listeners.notify()
    })
  }

  source = () => this.src
  setSource(src: DataSource) {
    if (src === this.src) return
    this.src = src
    this.active = src === 'player' ? this.player : this.demo
    this.listeners.notify()
  }

  listDecks = () => this.active.listDecks()
  getDeck = (id: string) => this.active.getDeck(id)
  matchesFor = (deckId: string) => this.active.matchesFor(deckId)
  allMatches = () => this.active.allMatches()
  addMatches = (m: MatchResult[]) => this.active.addMatches(m)
  getMatch = (id: string) => this.active.getMatch(id)
  listRuns = () => this.active.listRuns()
  getRun = (id: string) => this.active.getRun(id)
  listCommanders = () => this.active.listCommanders()
  getCommander = (id: string) => this.active.getCommander(id)
  ranks = () => this.active.ranks()
  reset = () => this.active.reset()
  /** Imports always go to the player's data, and show it. */
  importData(data: ImportData): number {
    const n = this.player.importData(data)
    this.setSource('player')
    return n
  }
  saveFailed = () => this.player.saveFailed()
  cloud = () => this.account().cloud?.() ?? NO_CLOUD
  retryCloud = () => this.account().retryCloud?.()
  acceptLocalOffer = () => this.account().acceptLocalOffer?.() ?? Promise.resolve()
  declineLocalOffer = () => this.account().declineLocalOffer?.()
  canSync = () => this.account().canSync?.() ?? true
  /** The player's repository, as one that may be backed by their account. */
  private account = (): DeckRepository => this.player
  subscribe = (fn: () => void) => this.listeners.subscribe(fn)
}
