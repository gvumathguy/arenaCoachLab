import type { Deck, MatchResult, RankInfo } from '../../models'
import { mergeRanks } from '../../ranks'
import type { AppUser } from '../accountService'
import type { CardService } from '../cardService'
import { PlayerDeckRepository, detail, type ImportData } from '../deckRepository'
import type { CloudWrite, PlayerCloud } from './gateway'
import { cardIdsIn, deckToLive, docId, fromLive, gameDocFields, gameDocId, gameRecord, gameToLive, isMadeUpDeckId, matchesToLive, syncEntry, userDocUpdate, type Doc, type LiveDocs, type SyncMeta } from './liveShape'

/** off: signed out (or a guest); loading: reading the account; ready; error: the last read or save failed. */
export type CloudState = 'off' | 'loading' | 'ready' | 'error'

const OWNER_KEY = 'acl-player-data-owner'
const storage = {
  get: (k: string) => { try { return localStorage.getItem(k) } catch { return null } },
  set: (k: string, v: string) => { try { localStorage.setItem(k, v) } catch { /* kept for this visit */ } },
}

/** The same text for the same content, whatever order the keys came in (Firestore returns them sorted). */
function stable(v: unknown): string {
  if (Array.isArray(v)) return `[${v.map(stable).join(',')}]`
  if (v && typeof v === 'object') return `{${Object.entries(v).filter(([, x]) => x !== undefined).sort(([a], [b]) => (a < b ? -1 : 1)).map(([k, x]) => `${JSON.stringify(k)}:${stable(x)}`).join(',')}}`
  return JSON.stringify(v) ?? 'null'
}

/** A deck document without what the store adds around the deck itself. */
const deckKey = (doc: Doc) => {
  const { savedAt: _s, arenaPlayerId: _i, arenaPlayerName: _n, ...deck } = doc
  return stable(deck)
}

/** What the account is known to hold, so a Sync writes only what is new or changed (no read back). */
interface Known {
  matchIds: Set<string>
  /** Deck document id → its content (`deckKey`). */
  decks: Map<string, string>
  /** Game document id → the stored game map. */
  games: Map<string, Doc>
}

function knownFrom(docs: LiveDocs): Known {
  const games = new Map<string, Doc>()
  for (const d of docs.games) {
    const r = gameRecord(d)
    if (typeof r.match_id === 'string') games.set(gameDocId(r.match_id, Number(r.game_number ?? 1)), r)
  }
  return {
    matchIds: new Set(docs.matches.flatMap((m) => (typeof m.matchId === 'string' ? [docId(m.matchId)] : []))),
    decks: new Map(docs.decks.flatMap((d) => (typeof d.arenaDeckId === 'string' ? [[docId(d.arenaDeckId), deckKey(d)] as const] : []))),
    games,
  }
}

export interface CloudDeckRepositoryOptions {
  /** The Firestore store, once the backend has loaded. */
  cloud: Promise<PlayerCloud>
  auth: { user(): AppUser | null; subscribe(fn: () => void): () => void }
  cards: CardService
  /** Called when the account's games have arrived (the app then shows the player's data, not the demo). */
  onCloudData?: () => void
  now?: () => string
}

/**
 * The player's decks and games, saved to their account in the live app's
 * Firestore shape (liveShape.ts) and kept in this browser as before, so the
 * screens stay instant and work offline.
 *
 * - Signing in reads the account once and merges it with what this browser has.
 * - A Sync writes only what is new or changed; games the live app stored are added to, never replaced.
 * - Signed out (or a guest), games stay in this browser; they are saved at the next sign-in.
 * - Another account signing in on this browser starts from its own data: nothing crosses over.
 */
export class CloudDeckRepository extends PlayerDeckRepository {
  private readonly opts: CloudDeckRepositoryOptions
  private uid: string | null = null
  private known: Known | null = null
  private state: CloudState = 'off'
  private queue: Promise<void> = Promise.resolve()
  /** Why the last read or save failed. */
  lastError: string | null = null

  constructor(opts: CloudDeckRepositoryOptions) {
    super()
    this.opts = opts
    opts.auth.subscribe(() => this.follow())
    this.follow()
  }

  cloudState = () => this.state

  /** Resolves when every read and save started so far has finished. */
  async whenIdle(): Promise<void> {
    let q: Promise<void>
    do {
      q = this.queue
      await q
    } while (q !== this.queue)
  }

  importData(data: ImportData): number {
    const added = super.importData(data)
    const uid = this.uid
    if (uid) this.enqueue(() => this.push(uid, new Set(data.matches.map((m) => m.id)), data.sync))
    return added
  }

  /** Forgets every deck and game here, and (signed in) deletes what was synced to the account. */
  reset() {
    super.reset()
    const uid = this.uid
    if (!uid) return
    this.enqueue(async () => {
      await (await this.opts.cloud).resetSynced(uid)
      if (this.uid === uid) this.known = { matchIds: new Set(), decks: new Map(), games: new Map() }
    })
  }

  private setState(s: CloudState, error: string | null = null) {
    this.lastError = error
    if (s === this.state) return
    this.state = s
    this.listeners.notify()
  }

  /** One job at a time, in order; a failure is reported and the games stay here for the next try. */
  private enqueue(job: () => Promise<void>) {
    this.queue = this.queue.then(job).catch((e: unknown) => this.setState('error', e instanceof Error ? e.message : String(e)))
  }

  private follow() {
    const u = this.opts.auth.user()
    const uid = u && !u.anonymous ? u.uid : null
    if (uid === this.uid) return
    this.uid = uid
    this.known = null
    if (!uid) return this.setState('off')
    this.enqueue(() => this.connect(uid))
  }

  private async connect(uid: string) {
    this.setState('loading')
    // Games another account left in this browser are not this player's.
    const owner = storage.get(OWNER_KEY)
    if (owner && owner !== uid) super.reset()
    const docs = await (await this.opts.cloud).read(uid)
    if (this.uid !== uid) return
    await this.opts.cards.resolve(cardIdsIn(docs))
    const known = knownFrom(docs)
    // What only this browser has (synced signed out, or while offline) is saved to the account below.
    const localOnly = new Set(this.matches.filter((m) => !known.matchIds.has(docId(m.matchId ?? m.id))).map((m) => m.id))
    this.mergeIn(fromLive(docs, this.opts.cards))
    this.known = known
    storage.set(OWNER_KEY, uid)
    this.setState('ready')
    if (this.hasData()) this.opts.onCloudData?.()
    if (localOnly.size) await this.push(uid, localOnly)
  }

  /** The account's data joins what is here: a newer deck list and the fuller game record win; ties stay as they are. */
  private mergeIn(data: { decks: Deck[]; matches: MatchResult[]; ranks: RankInfo[] }) {
    if (!data.decks.length && !data.matches.length && !data.ranks.length) return
    const decks = new Map(this.decks.map((d) => [d.id, d]))
    for (const d of data.decks) {
      const old = decks.get(d.id)
      if (!old || (d.updatedAt ?? '') > (old.updatedAt ?? '')) decks.set(d.id, d)
    }
    const games = new Map(this.matches.map((m) => [m.id, m]))
    for (const m of data.matches) {
      const old = games.get(m.id)
      if (!old || detail(m) > detail(old)) games.set(m.id, m)
    }
    this.decks = [...decks.values()]
    this.matches = [...games.values()].sort((a, b) => a.playedAt.localeCompare(b.playedAt))
    this.extras = { ...this.extras, ranks: mergeRanks(this.extras.ranks, data.ranks) }
    this.changed()
  }

  /** Saves the games in `scope` (by id), their matches and any deck that changed. */
  private async push(uid: string, scope: Set<string>, sync?: SyncMeta) {
    const known = this.known
    if (!known || this.uid !== uid) return
    const at = sync?.at ?? (this.opts.now ?? (() => new Date().toISOString()))()
    const tag: Doc = { ...(sync?.playerId ? { arenaPlayerId: sync.playerId } : {}), ...(sync?.playerName ? { arenaPlayerName: sync.playerName } : {}) }
    const write: CloudWrite = { decks: [], matches: [], games: [] }

    const deckKeys = new Map<string, string>()
    for (const d of this.decks) {
      if (isMadeUpDeckId(d.id)) continue
      const doc = deckToLive(d)
      const key = deckKey(doc)
      if (known.decks.get(docId(d.id)) === key) continue
      deckKeys.set(docId(d.id), key)
      write.decks.push({ id: docId(d.id), doc: { ...doc, ...tag, savedAt: at } })
    }

    const games = this.matches.filter((m) => scope.has(m.id))
    const matchIds = new Set(games.map((m) => m.matchId ?? m.id))
    // Only new matches are written; known ones never change (as the live app does).
    const fresh = matchesToLive(this.matches.filter((m) => matchIds.has(m.matchId ?? m.id)), (id) => this.getDeck(id)?.name).filter((m) => !known.matchIds.has(docId(m.matchId as string)))
    for (const m of fresh) write.matches.push({ id: docId(m.matchId as string), doc: { ...m, ...tag, savedAt: at } })

    const records = new Map<string, Doc>()
    for (const g of games) {
      const t = gameToLive(g, this.getDeck(g.deckId), known.games.get(gameDocId(g.matchId ?? g.id, g.gameNo ?? 1)))
      if (!t) continue
      const old = known.games.get(t.id)
      if (old && stable(old) === stable(t.record)) continue
      records.set(t.id, t.record)
      write.games.push({ id: t.id, doc: gameDocFields(t.record) })
    }

    if (sync) {
      const decksSeen = new Set(games.map((g) => g.deckId)).size
      write.sync = syncEntry(sync, { decksSeen, matchesSeen: matchIds.size, newMatches: fresh.length })
      write.user = userDocUpdate(sync, write.sync, { totalMatches: known.matchIds.size + fresh.length, totalDecks: new Set([...known.decks.keys(), ...deckKeys.keys()]).size }, this.extras.ranks)
      write.arenaAccount = sync.playerId
    }
    if (!sync && !write.decks.length && !write.matches.length && !write.games.length) return

    await (await this.opts.cloud).write(uid, write)
    for (const [id, key] of deckKeys) known.decks.set(id, key)
    for (const m of write.matches) known.matchIds.add(m.id)
    for (const [id, r] of records) known.games.set(id, r)
    this.setState('ready')
  }
}
