import type { Deck, MatchResult, RankInfo } from '../../models'
import { mergeRanks } from '../../ranks'
import type { AppUser } from '../accountService'
import type { CardService } from '../cardService'
import { PLAYER_DATA_KEY, PlayerDeckRepository, detail, type CloudState, type CloudStatus, type ImportData, type LocalOffer } from '../deckRepository'
import type { DocWrite, PlayerCloud } from './gateway'
import { buildPlayerSummary, keepLiveBoards, summaryFingerprint } from './playerSummary'
import { cardIdsIn, deckToLive, fingerprintsToLive, docId, fromLive, gameDocFields, gameDocId, gameRecord, gameToLive, isMadeUpDeckId, labBlock, matchesToLive, sameDeckContent, syncEntry, userDocUpdate, type Doc, type LiveDocs, type SyncMeta } from './liveShape'

/** This browser's copy of one account's data. Nothing is kept for a signed-out visitor. */
const cacheKey = (uid: string) => `${PLAYER_DATA_KEY}:${uid}`
/** Games in that copy not yet saved to the account (a failed save, a closed tab). */
const pendingKey = (uid: string) => `${cacheKey(uid)}:pending`
/** The Arena account that copy's games were last synced from, for saves made without a Sync. */
const fromKey = (uid: string) => `${cacheKey(uid)}:from`
/** Whose log the games of the test period (the old, account-less key) came from; copied before a sign-out clears the Sync's own note. */
const LEGACY_FROM_KEY = `${PLAYER_DATA_KEY}:legacy-from`
/** 'accepted' or 'declined': the test period's games are offered once. */
const LEGACY_OFFER_KEY = `${PLAYER_DATA_KEY}:legacy-offer`
/** The Sync's note of whose log was last read (logSyncService's key). */
const SYNCED_FROM_KEY = 'acl-synced-from'
/** The last stats summary this browser wrote for an account (live: `stats_summary_print_<uid>`), so an unchanged one isn't written again. */
const summaryKey = (uid: string) => `acl-stats-summary-print:${uid}`

const storage = {
  get: (k: string) => { try { return localStorage.getItem(k) } catch { return null } },
  set: (k: string, v: string) => { try { localStorage.setItem(k, v) } catch { /* kept for this visit */ } },
  remove: (k: string) => { try { localStorage.removeItem(k) } catch { /* nothing to remove */ } },
  keys: (): string[] => { try { return Object.keys(localStorage) } catch { return [] } },
  json<T>(k: string): T | null {
    try {
      return JSON.parse(localStorage.getItem(k) ?? 'null') as T | null
    } catch {
      return null
    }
  },
}

/** The same text for the same content, whatever order the keys came in (Firestore returns them sorted). */
function stable(v: unknown): string {
  if (Array.isArray(v)) return `[${v.map(stable).join(',')}]`
  if (v && typeof v === 'object') return `{${Object.entries(v).filter(([, x]) => x !== undefined).sort(([a], [b]) => (a < b ? -1 : 1)).map(([k, x]) => `${JSON.stringify(k)}:${stable(x)}`).join(',')}}`
  return JSON.stringify(v) ?? 'null'
}

const isObj = (v: unknown): v is Doc => typeof v === 'object' && v !== null && !Array.isArray(v)
/** A deck document the Lab made whole (`lab.mapped`); any other was stored by the live app. */
const labMade = (doc: Doc) => isObj(doc.lab) && doc.lab.mapped === true
/** A deck document without what is stored around the deck itself. */
const deckCore = (doc: Doc) => {
  const { savedAt: _s, arenaPlayerId: _i, arenaPlayerName: _n, ...deck } = doc
  return stable(deck)
}

type Tag = { playerId?: string; playerName?: string }
type Saved = { decks: Deck[]; matches: MatchResult[]; ranks: RankInfo[] }
const EMPTY: Saved = { decks: [], matches: [], ranks: [] }

/** What the account is known to hold, so a Sync writes only what is new or changed (no read back). */
interface Known {
  matchIds: Set<string>
  /** Deck document id → the stored document. */
  decks: Map<string, Doc>
  /** Game document id → the stored game map. */
  games: Map<string, Doc>
  /** users/{uid}.arenaAccounts: the Wizards accounts synced into this account. */
  arenaAccounts: string[]
}

function knownFrom(docs: LiveDocs): Known {
  const games = new Map<string, Doc>()
  for (const d of docs.games) {
    const r = gameRecord(d)
    if (typeof r.match_id === 'string') games.set(gameDocId(r.match_id, Number(r.game_number ?? 1)), r)
  }
  const accounts = docs.user?.arenaAccounts
  return {
    matchIds: new Set(docs.matches.flatMap((m) => (typeof m.matchId === 'string' ? [docId(m.matchId)] : []))),
    decks: new Map(docs.decks.flatMap((d) => (typeof d.arenaDeckId === 'string' ? [[docId(d.arenaDeckId), d] as const] : []))),
    games,
    arenaAccounts: Array.isArray(accounts) ? accounts.filter((a): a is string => typeof a === 'string') : [],
  }
}

export interface CloudDeckRepositoryOptions {
  /** The Firestore store, once the backend has loaded. */
  cloud: Promise<PlayerCloud>
  auth: { user(): AppUser | null; subscribe(fn: () => void): () => void }
  cards: CardService
  /** Called when the account's games have arrived (the app then shows the player's data, not the demo). */
  onCloudData?: () => void
  /** Called when the player signs out (or another account signs in): the app clears what else it keeps of them. */
  onSignedOut?: () => void
  /** The account is blocked (live: blocked/{uid}): nothing is written. */
  blocked?: () => boolean
  now?: () => string
}

/**
 * The player's decks and games, with their account as the source of truth
 * (Firestore, in the live app's shape: liveShape.ts). What this browser keeps
 * is a copy of that account's data, under that account's id, so the screens
 * stay instant; nothing is kept for a signed-out visitor.
 *
 * - Signing in reads the account. What it holds is what shows, plus games of
 *   this account not saved yet (a failed save); those are saved then.
 * - A Sync writes only what is new or changed. Games and decks the live app
 *   stored are added to (`lab`), never replaced.
 * - Signing out clears the copy. Another account signing in never sees or
 *   receives the previous one's games.
 * - Games left by the test period (before accounts) are never uploaded on
 *   their own: they are offered once (`cloud().offer`), and only when their
 *   Arena account is one of this account's, or the account has none yet.
 */
export class CloudDeckRepository extends PlayerDeckRepository {
  private readonly opts: CloudDeckRepositoryOptions
  private uid: string | null = null
  private known: Known | null = null
  private status: CloudStatus = { state: 'off', error: null, offer: null }
  private queue: Promise<void> = Promise.resolve()
  private pending = new Set<string>()
  private tag: Tag = {}

  constructor(opts: CloudDeckRepositoryOptions) {
    super(EMPTY)
    this.opts = opts
    // A backend that can't start shows as an error at sign-in, not as an unhandled failure.
    opts.cloud.catch(() => {})
    // Before a sign-out clears the Sync's note: whose log the test period's games came from.
    if (storage.get(PLAYER_DATA_KEY) && !storage.get(LEGACY_FROM_KEY)) {
      const from = storage.get(SYNCED_FROM_KEY)
      if (from) storage.set(LEGACY_FROM_KEY, from)
    }
    opts.auth.subscribe(() => this.follow())
    this.follow()
  }

  cloud = () => this.status
  /** A Sync has somewhere to save only for a signed-in player. */
  canSync = () => this.uid != null && !this.blocked()
  private blocked = () => this.opts.blocked?.() ?? false

  /** Resolves when every read and save started so far has finished. */
  async whenIdle(): Promise<void> {
    let q: Promise<void>
    do {
      q = this.queue
      await q
    } while (q !== this.queue)
  }

  /** Reads the account again (after a failed read). */
  retryCloud() {
    const uid = this.uid
    if (uid) this.enqueue(() => this.connect(uid))
  }

  importData(data: ImportData): number {
    const uid = this.uid
    // No account, nowhere to save: nothing is kept (a sign-in is required). A blocked account writes nothing.
    if (!uid || this.blocked()) return 0
    const added = super.importData(data)
    for (const m of data.matches) this.pending.add(m.id)
    if (data.sync?.playerId) this.tag = { playerId: data.sync.playerId, playerName: data.sync.playerName }
    this.savePending(uid)
    this.enqueue(() => this.push(uid, new Set(data.matches.map((m) => m.id)), new Set(data.decks.map((d) => d.id)), data.sync))
    return added
  }

  /**
   * Forgets every deck and game here and, signed in, deletes everything synced
   * to the account, the live app's documents included (its `resetSyncedData`).
   */
  reset() {
    const uid = this.uid
    if (uid && this.blocked()) return
    super.reset()
    this.pending.clear()
    if (!uid) return
    this.savePending(uid)
    this.enqueue(async () => {
      await (await this.opts.cloud).resetSynced(uid)
      if (this.uid === uid) this.known = { matchIds: new Set(), decks: new Map(), games: new Map(), arenaAccounts: [] }
    })
  }

  /** Saves the offered games to the account, under the Arena account they came from. */
  async acceptLocalOffer(): Promise<void> {
    const uid = this.uid
    const offer = this.status.offer
    if (!uid || !offer) return
    const legacy = PlayerDeckRepository.read(PLAYER_DATA_KEY)
    storage.set(LEGACY_OFFER_KEY, 'accepted')
    this.update({ offer: null })
    const added = super.importData({ decks: legacy.decks, matches: legacy.matches, ranks: legacy.ranks })
    for (const m of legacy.matches) this.pending.add(m.id)
    this.tag = { playerId: offer.playerId, playerName: offer.playerName }
    this.savePending(uid)
    // They live in the account's copy now (and stay pending until saved).
    storage.remove(PLAYER_DATA_KEY)
    storage.remove(LEGACY_FROM_KEY)
    if (added || this.hasData()) this.opts.onCloudData?.()
    this.enqueue(() => this.push(uid, new Set(legacy.matches.map((m) => m.id)), new Set(legacy.decks.map((d) => d.id)), undefined, true))
    await this.whenIdle()
  }

  /** Leaves the offered games where they are (this browser); they are not offered again. */
  declineLocalOffer() {
    if (!this.status.offer) return
    storage.set(LEGACY_OFFER_KEY, 'declined')
    this.update({ offer: null })
  }

  protected storageKey() {
    return this.uid ? cacheKey(this.uid) : null
  }

  /** The account is where games are saved (its failures show in `cloud()`); this browser's copy is only a cache. */
  saveFailed() {
    return false
  }

  private update(change: Partial<CloudStatus>) {
    const next = { ...this.status, ...change }
    if (next.state === this.status.state && next.error === this.status.error && next.offer === this.status.offer) return
    this.status = next
    this.listeners.notify()
  }
  private setState(state: CloudState, error: string | null = null) {
    this.update({ state, error })
  }

  /** One job at a time, in order; a failure is reported and unsaved games stay pending for the next try. */
  private enqueue(job: () => Promise<void>) {
    this.queue = this.queue.then(job).catch((e: unknown) => this.setState('error', e instanceof Error ? e.message : String(e)))
  }

  private savePending(uid: string) {
    if (this.pending.size) storage.set(pendingKey(uid), JSON.stringify([...this.pending]))
    else storage.remove(pendingKey(uid))
    if (this.tag.playerId) storage.set(fromKey(uid), JSON.stringify(this.tag))
  }

  /** In memory only (the stored copy is handled by the caller). */
  private setLocal(data: Saved) {
    this.decks = data.decks
    this.matches = data.matches
    this.extras = { ...this.extras, ranks: data.ranks }
  }

  private follow() {
    const u = this.opts.auth.user()
    const uid = u && !u.anonymous ? u.uid : null
    if (uid === this.uid) return
    const previous = this.uid
    this.uid = uid
    this.known = null
    this.pending = new Set()
    this.tag = {}
    if (previous) {
      // Signed out, or another account: the previous player's data leaves this browser.
      for (const k of [cacheKey(previous), pendingKey(previous), fromKey(previous)]) storage.remove(k)
      this.setLocal(EMPTY)
      this.opts.onSignedOut?.()
    }
    this.update({ state: uid ? 'loading' : 'off', error: null, offer: null })
    if (previous) this.listeners.notify()
    if (uid) this.enqueue(() => this.connect(uid))
  }

  private async connect(uid: string) {
    this.setState('loading')
    // Copies other accounts left here (a tab closed without signing out) are not this player's.
    for (const k of storage.keys()) if (k.startsWith(`${PLAYER_DATA_KEY}:`) && !k.startsWith(`${PLAYER_DATA_KEY}:legacy-`) && !k.startsWith(cacheKey(uid))) storage.remove(k)
    // This account's copy shows at once; the account's own data replaces it below.
    const cached = PlayerDeckRepository.read(cacheKey(uid))
    this.pending = new Set(storage.json<string[]>(pendingKey(uid)) ?? [])
    this.tag = storage.json<Tag>(fromKey(uid)) ?? {}
    if (!this.hasData() && (cached.decks.length || cached.matches.length)) {
      this.setLocal(cached)
      this.listeners.notify()
      this.opts.onCloudData?.()
    }
    const docs = await (await this.opts.cloud).read(uid)
    if (this.uid !== uid) return
    await this.opts.cards.resolve(cardIdsIn(docs))
    if (this.uid !== uid) return
    this.known = knownFrom(docs)
    this.adopt(fromLive(docs, this.opts.cards))
    this.update({ state: 'ready', error: null, offer: this.legacyOffer(this.known.arenaAccounts) })
    if (this.hasData()) this.opts.onCloudData?.()
    if (this.pending.size) await this.push(uid, new Set(this.pending), new Set(this.decks.map((d) => d.id)))
  }

  /**
   * The account's data becomes what is here. From this browser's copy only
   * games still waiting to be saved stay (with their decks), and a fuller
   * record of a game the account holds too.
   */
  private adopt(account: Saved) {
    const mine = new Map(this.matches.map((m) => [m.id, m]))
    const games = new Map(account.matches.map((m) => [m.id, m]))
    for (const [id, m] of games) {
      const local = mine.get(id)
      if (local && detail(local) > detail(m)) games.set(id, local)
    }
    for (const id of [...this.pending]) {
      const local = mine.get(id)
      if (!local) this.pending.delete(id)
      else if (!games.has(id)) games.set(id, local)
    }
    const waiting = new Set([...this.pending].map((id) => mine.get(id)?.deckId))
    const decks = new Map(account.decks.map((d) => [d.id, d]))
    for (const d of this.decks) {
      const theirs = decks.get(d.id)
      if (theirs ? waiting.has(d.id) && (d.updatedAt ?? '') > (theirs.updatedAt ?? '') : waiting.has(d.id)) decks.set(d.id, d)
    }
    this.setLocal({ decks: [...decks.values()], matches: [...games.values()].sort((a, b) => a.playedAt.localeCompare(b.playedAt)), ranks: this.pending.size ? mergeRanks(account.ranks, this.extras.ranks) : account.ranks })
    this.changed()
  }

  /** users/{uid}.logFingerprints as the server has it now (another app may have added to it); null when it can't be read. */
  private async currentFingerprints(uid: string, cloud: PlayerCloud): Promise<{ map: unknown } | null> {
    try {
      return { map: (await cloud.readUser(uid))?.logFingerprints }
    } catch {
      return null
    }
  }

  /** Writes users/{uid}/stats/summary from the account's games, unless it is the one this browser wrote last. */
  private async publishSummary(uid: string, cloud: PlayerCloud) {
    try {
      if (!this.matches.length) return
      const summary = buildPlayerSummary(this.matches, (id) => this.getDeck(id), new Date((this.opts.now ?? (() => new Date().toISOString()))()))
      const print = summaryFingerprint(summary)
      if (storage.get(summaryKey(uid)) === print) return
      // The old app's archetype and matchup boards stay (a failed read writes nothing rather than lose them).
      const stored = await cloud.readStatsSummary(uid)
      await cloud.saveStatsSummary(uid, keepLiveBoards(summary, stored))
      storage.set(summaryKey(uid), print)
    } catch {
      // Offline, blocked, refused: the next Sync tries again.
    }
  }

  /** The test period's games, when they may be offered to this account. */
  private legacyOffer(arenaAccounts: string[]): LocalOffer | null {
    if (storage.get(LEGACY_OFFER_KEY)) return null
    const games = PlayerDeckRepository.read(PLAYER_DATA_KEY).matches.length
    if (!games) return null
    const from = storage.json<{ id?: string; tag?: string }>(LEGACY_FROM_KEY) ?? storage.json<{ id?: string; tag?: string }>(SYNCED_FROM_KEY)
    // Only games known to come from one of this account's Arena accounts, or the first one it will hold.
    if (!from?.id || (arenaAccounts.length > 0 && !arenaAccounts.includes(from.id))) return null
    return { playerName: from.tag, playerId: from.id, games }
  }

  /**
   * Saves the games in `scope` (by id), their matches and the decks in `deckIds` that changed.
   * Order: games, then matches (only those whose games were all saved), then decks, then the
   * profile and the sync entry. `addAccount`: the upload names an Arena account new to the profile.
   */
  private async push(uid: string, scope: Set<string>, deckIds: Set<string>, sync?: SyncMeta, addAccount = false) {
    const known = this.known
    if (!known || this.uid !== uid) return
    const cloud = await this.opts.cloud
    const at = sync?.at ?? (this.opts.now ?? (() => new Date().toISOString()))()
    const playerId = sync?.playerId ?? this.tag.playerId
    const playerName = sync?.playerId ? sync.playerName : this.tag.playerName
    const tag: Doc = { ...(playerId ? { arenaPlayerId: playerId } : {}), ...(playerName ? { arenaPlayerName: playerName } : {}) }
    const failed: string[] = []

    // 1. Games.
    const games = this.matches.filter((m) => scope.has(m.id))
    const gameWrites: DocWrite[] = []
    const records = new Map<string, Doc>()
    const docOf = new Map<string, string>()
    for (const g of games) {
      const t = gameToLive(g, this.getDeck(g.deckId), known.games.get(gameDocId(g.matchId ?? g.id, g.gameNo ?? 1)))
      if (!t) continue
      docOf.set(g.id, t.id)
      const old = known.games.get(t.id)
      if (old && stable(old) === stable(t.record)) continue
      records.set(t.id, t.record)
      gameWrites.push({ id: t.id, doc: gameDocFields(t.record) })
    }
    if (gameWrites.length) failed.push(...(await cloud.write(uid, { games: gameWrites })).failed)
    const lost = new Set(failed.map((p) => p.split('/')[1]))
    for (const [id, r] of records) if (!lost.has(id)) known.games.set(id, r)

    // 2. Matches: only new ones (known ones never change, as in the live app), and only once their games are in.
    const matchIds = new Set(games.map((m) => m.matchId ?? m.id))
    const waiting = new Set(games.filter((g) => lost.has(docOf.get(g.id) ?? '')).map((g) => g.matchId ?? g.id))
    const fresh = matchesToLive(this.matches.filter((m) => matchIds.has(m.matchId ?? m.id)), (id) => this.getDeck(id)?.name)
      .filter((m) => !known.matchIds.has(docId(m.matchId as string)) && !waiting.has(m.matchId as string))
    if (fresh.length) {
      const res = await cloud.write(uid, { matches: fresh.map((m) => ({ id: docId(m.matchId as string), doc: { ...m, ...tag, savedAt: at } })) })
      failed.push(...res.failed)
      const refused = new Set(res.failed.map((p) => p.split('/')[1]))
      for (const m of fresh) if (!refused.has(docId(m.matchId as string))) known.matchIds.add(docId(m.matchId as string))
    }
    const newMatches = fresh.filter((m) => known.matchIds.has(docId(m.matchId as string))).length
    // A game is saved once its document and its match are.
    for (const g of games) if (!lost.has(docOf.get(g.id) ?? '') && known.matchIds.has(docId(g.matchId ?? g.id))) this.pending.delete(g.id)

    // 3. Decks.
    const deckWrites: DocWrite[] = []
    const after = new Map<string, Doc>()
    for (const d of this.decks) {
      if (isMadeUpDeckId(d.id) || !(deckIds.has(d.id) || d.deletedInArena)) continue
      const id = docId(d.id)
      const stored = known.decks.get(id)
      const whole: Doc = { ...deckToLive(d), ...tag, savedAt: at }
      if (!stored) {
        deckWrites.push({ id, doc: whole })
        after.set(id, whole)
      } else if (labMade(stored)) {
        // The Lab's own document: rewritten when the deck changed.
        if (deckCore(stored) === deckCore(whole)) continue
        deckWrites.push({ id, doc: whole, fields: Object.keys(whole) })
        after.set(id, { ...stored, ...whole })
      } else {
        // The live app's document: its fields stay. It gains `lab`; a list edited in Arena since is saved as the live app would.
        const lab = labBlock(d)
        const edited = !sameDeckContent(d, stored) && (d.updatedAt ?? '') > String(stored.lastUpdated ?? '')
        const { arenaDeckId: _a, format: _f, lab: _l, ...list } = whole
        const doc: Doc = edited ? { ...list, lab } : { lab }
        if (!edited && stable(stored.lab) === stable(lab)) continue
        deckWrites.push({ id, doc, fields: Object.keys(doc) })
        after.set(id, { ...stored, ...doc })
      }
    }
    if (deckWrites.length) {
      const res = await cloud.write(uid, { decks: deckWrites })
      failed.push(...res.failed)
      const refused = new Set(res.failed.map((p) => p.split('/')[1]))
      for (const [id, doc] of after) if (!refused.has(id)) known.decks.set(id, doc)
    }

    // 4. The profile and the sync entry, counting what is in the account now.
    if (sync) {
      const entry = syncEntry(sync, { decksSeen: new Set(games.map((g) => g.deckId)).size, matchesSeen: matchIds.size, newMatches })
      const user = userDocUpdate(sync, entry, { totalMatches: known.matchIds.size, totalDecks: known.decks.size }, this.extras.ranks)
      // logFingerprints written whole from the account's current map (pruned); merged as before when it can't be read.
      const prints = sync.fingerprints && Object.keys(sync.fingerprints).length ? await this.currentFingerprints(uid, cloud) : null
      if (prints && sync.fingerprints) delete user.logFingerprints
      await cloud.write(uid, { user, arenaAccount: sync.playerId, sync: entry, ...(prints && sync.fingerprints ? { fingerprints: fingerprintsToLive(prints.map, sync.fingerprints, sync.at) } : {}) })
    } else if (addAccount && playerId) {
      await cloud.write(uid, { user: { archiveMatchCount: known.matchIds.size, archiveDeckCount: known.decks.size }, arenaAccount: playerId })
    }
    if (playerId && !known.arenaAccounts.includes(playerId) && (sync || addAccount)) known.arenaAccounts.push(playerId)
    // Admin › All players: this player's summary, once per Sync that saved something; never fails the Sync.
    if (sync && (records.size || newMatches)) await this.publishSummary(uid, cloud)
    this.savePending(uid)
    if (failed.length) throw new Error(`${failed.length} of your games or decks could not be saved to your account. They are kept here and sent again at the next Sync.`)
    this.setState('ready')
  }
}
