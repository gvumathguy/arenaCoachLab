/**
 * The live app's Firestore shape (mtgArenaCoach) and the Lab's model, mapped
 * both ways with pure functions. Nothing here touches Firebase.
 *
 * Live, under users/{uid} (deck_repository.dart, `saveLogArchive` and `saveGames`):
 * - arenaDecks/{deckId}     ArenaDeck.toMap + account tag + savedAt
 * - arenaMatches/{matchId}  MatchResult.toMap (one per MATCH) + account tag + savedAt
 * - arenaGames/{matchId}_{n} `{data: JSON of the game map, ended_at, deck_name, format, match_type, complete, savedAt}`
 * - the user doc            lastLogSync, archiveMatchCount, rank… (LogArchive.userDocUpdate)
 *
 * The Lab keeps one record per GAME. What only the Lab knows goes in additively,
 * under one key the Flutter readers ignore: `lab` (in a deck document, and inside
 * a game's JSON). A game the live app stored is never replaced, only added to.
 */
import { fromOldAppExport, type OldAppTables } from '../../import/oldAppExport'
import { brawlVariantOf, classifyEvent, formatFromDeckFormat } from '../../log/eventFormat'
import { isPlayerCreated } from '../../log/mtgaLogParser'
import { deckColors, entries, ranksFrom } from '../../log/toLab'
import type { ArenaCard } from '../../log/types'
import type { CardEntry, Deck, Format, MatchResult, RankInfo } from '../../models'
import { currentRank, mergeRanks } from '../../ranks'
import type { CardService } from '../cardService'

export type Doc = Record<string, unknown>

/** One account's synced documents, as stored. */
export interface LiveDocs {
  user?: Doc
  decks: Doc[]
  matches: Doc[]
  /** arenaGames documents as stored (the game is a JSON string under `data`). */
  games: Doc[]
}

/** What a Sync knows beyond its decks and games (the live app's LogArchive). */
export interface SyncMeta {
  /** ISO 8601, UTC. */
  at: string
  /** Shown in the live app's sync history: "windows", "web (Chrome)"… */
  source: string
  logsRead: number
  detailedLogsEnabled: boolean
  /** The Wizards account the log came from. */
  playerId?: string
  playerName?: string
  /** What was read: log key → fingerprint (core/log/fingerprint.ts), merged into users/{uid}.logFingerprints. */
  fingerprints?: Record<string, string>
}

/** The version of the Lab's additive block. */
const LAB_V = 1

/** Firestore ids can't hold a slash (the live app's `_docId`). */
export const docId = (id: string) => id.replaceAll('/', '_')
/** The live app's `gameDocId`: one document per game of a match. */
export const gameDocId = (matchId: string, gameNumber: number) => `${matchId}_${gameNumber}`.replaceAll('/', '_')

const str = (v: unknown) => (typeof v === 'string' && v ? v : undefined)
const num = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) ? v : undefined)
const isObj = (v: unknown): v is Doc => typeof v === 'object' && v !== null && !Array.isArray(v)
/** Firestore refuses `undefined`: leave those keys out. */
const clean = <T extends object>(o: T): T => Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined)) as T

/** Decks the Lab makes up for games whose deck was never stored; never written back. */
export const isMadeUpDeckId = (id: string) => id.startsWith('old-app:') || id.startsWith('unassigned:')

// ---------------------------------------------------------------------------
// Reading

/** The game map of an arenaGames document: the JSON under `data`, or (older documents) the fields themselves. */
export function gameRecord(doc: Doc): Doc {
  if (typeof doc.data === 'string') {
    try {
      const r: unknown = JSON.parse(doc.data)
      if (isObj(r)) return r
    } catch {
      /* unreadable: fall through to the fields */
    }
  }
  return doc
}

const labGame = (record: Doc): MatchResult | undefined => {
  const lab = record.lab
  return isObj(lab) && isObj(lab.game) && typeof lab.game.id === 'string' ? (lab.game as unknown as MatchResult) : undefined
}

const cardLines = (v: unknown): ArenaCard[] =>
  (Array.isArray(v) ? v : []).flatMap((c) => (isObj(c) && num(c.grpId) != null ? [{ grpId: num(c.grpId)!, count: num(c.count) ?? 1 }] : []))

function deckFromLive(doc: Doc, cards: CardService, played?: Format): Deck | undefined {
  const id = str(doc.arenaDeckId)
  if (!id) return undefined
  const lab = isObj(doc.lab) ? doc.lab : {}
  const name = str(doc.name) ?? 'Deck'
  const commander = entries(cardLines(lab.commander), cards).map((c): CardEntry => ({ ...c, commander: true }))
  const main = [...commander, ...entries(cardLines(doc.mainboard), cards)]
  const size = main.reduce((n, c) => n + c.count, 0)
  const format = (str(lab.format) as Format | undefined) ?? formatFromDeckFormat(str(doc.format)) ?? played ?? (size >= 40 && size <= 50 ? 'Limited' : size >= 99 ? 'Brawl' : 'Standard')
  const handedOut = !isPlayerCreated({ id, name, mainboard: [], sideboard: [], arenaProvided: doc.arenaProvided === true })
  return clean({
    id,
    name,
    format,
    colors: Array.isArray(lab.colors) ? (lab.colors as Deck['colors']) : deckColors(main),
    cards: main,
    sideboard: entries(cardLines(doc.sideboard), cards),
    source: 'arena' as const,
    updatedAt: str(doc.lastUpdated),
    hidden: lab.hidden === true || (lab.hidden == null && handedOut) || undefined,
    deletedInArena: lab.deletedInArena === true || undefined,
    history: Array.isArray(lab.history) ? (lab.history as Deck['history']) : undefined,
  })
}

const outcomeOf = (v: unknown): 'win' | 'loss' | 'draw' | undefined => (v === 'win' || v === 'loss' || v === 'draw' ? v : undefined)

/** A match the store holds no games for: one record with its result (as the Lab's own log import does). */
function matchOnly(m: Doc, deck: Deck | undefined): MatchResult | undefined {
  const matchId = str(m.matchId)
  if (!matchId) return undefined
  const eventId = str(m.eventId)
  const gameWins = num(m.gameWins) ?? 0
  const gameLosses = num(m.gameLosses) ?? 0
  const ev = classifyEvent(eventId, { gamesInMatch: gameWins + gameLosses, deckFormat: deck?.format })
  const started = Date.parse(str(m.startedAt) ?? '')
  const ended = Date.parse(str(m.endedAt) ?? '')
  const outcome = outcomeOf(m.result) ?? 'draw'
  const commander = deck?.cards.filter((c) => c.commander).map((c) => c.name).join(' + ')
  return clean({
    id: matchId,
    matchId,
    deckId: str(m.arenaDeckId) ?? `unassigned:${eventId ?? 'unknown'}`,
    format: ev.format,
    ...(ev.format === 'Brawl' ? { brawlVariant: brawlVariantOf(eventId, { deckSize: deck?.cards.reduce((n, c) => n + c.count, 0) }), commander: commander || undefined } : {}),
    playedAt: str(m.endedAt) ?? str(m.startedAt) ?? new Date(0).toISOString(),
    won: outcome === 'win',
    draw: outcome === 'draw' || undefined,
    opponentColors: [],
    onPlay: typeof m.onPlay === 'boolean' ? m.onPlay : undefined,
    turns: 0,
    bo: ev.bo,
    minutes: Number.isFinite(started) && Number.isFinite(ended) && ended > started ? Math.round((ended - started) / 60000) : undefined,
    opponentName: str(m.opponent),
    eventId,
    eventName: ev.displayName,
    gameWins,
    gameLosses,
    matchOutcome: outcome,
  })
}

/** The live rank document (PlayerRank.toMap) and the Lab's season history, as the Lab's ranks. */
function ranksFromUser(user?: Doc): RankInfo[] {
  if (!user) return []
  const history = Array.isArray(user.labRanks) ? (user.labRanks as RankInfo[]).filter((r) => isObj(r) && typeof r.tier === 'string') : []
  const r = isObj(user.rank) ? user.rank : undefined
  const ladder = (v: unknown) => (isObj(v) && typeof v.tier === 'string' ? { tier: v.tier, level: num(v.level), step: num(v.step), percentile: num(v.percentile), place: num(v.place), won: num(v.won) ?? 0, lost: num(v.lost) ?? 0 } : undefined)
  const live = r ? ranksFrom({ constructed: ladder(r.constructed), limited: ladder(r.limited), seasonOrdinal: num(r.seasonOrdinal), at: str(r.updatedAt) }).map((x) => clean({ ...x })) : []
  return history.length ? mergeRanks(history, live) : live
}

/**
 * An account's stored documents as the Lab's decks, games and ranks. Card
 * names, colors and types come from the card service: resolve the ids first
 * (`cardIdsIn`).
 */
export function fromLive(docs: LiveDocs, cards: CardService): { decks: Deck[]; matches: MatchResult[]; ranks: RankInfo[] } {
  const records = docs.games.map(gameRecord)
  const own: MatchResult[] = []
  const theirs: Doc[] = []
  for (const r of records) {
    const g = labGame(r)
    if (g) own.push(g)
    // A game the live app has not finished: its own screens leave it out (`complete != false`), so does the Lab.
    else if (str(r.match_id) && r.complete !== false) theirs.push(r)
  }

  // Games the live app stored go through the reader the old-app export already uses: same field names.
  const tables: OldAppTables = {
    games: [...theirs].sort((a, b) => (num(a.game_number) ?? 1) - (num(b.game_number) ?? 1)).map((r) => ({ ...r, commander: r.commander_name })),
    decks: [],
    deckLists: [],
    cardsPerGame: theirs.flatMap((r) => {
      const rows = (list: unknown, kind: string) => (Array.isArray(list) ? list : []).map((card_id) => ({ match_id: r.match_id, game_number: r.game_number, kind, card_id }))
      return [...rows(r.cards_seen ?? r.opening_hand, 'seen'), ...rows(r.opp_cards, 'opponent_revealed')]
    }),
  }
  const read = fromOldAppExport(tables, cards)
  const byMatch = new Map(docs.matches.flatMap((m) => (str(m.matchId) ? [[str(m.matchId)!, m] as const] : [])))
  const unknownPlay = new Set(theirs.filter((r) => typeof r.on_play !== 'boolean').map((r) => `${r.match_id}#${num(r.game_number) ?? 1}`))
  const fromGames = read.matches.map((game): MatchResult => {
    // The reader says "on the draw" when the live app did not know: leave it unset instead.
    const g = unknownPlay.has(`${game.matchId ?? game.id}#${game.gameNo ?? 1}`) ? clean({ ...game, onPlay: undefined }) : game
    const m = byMatch.get(g.matchId ?? g.id)
    if (!m) return g
    // The match document is the live app's count of the match: its result and score stand.
    const wins = num(m.gameWins) ?? 0
    const losses = num(m.gameLosses) ?? 0
    return clean({ ...g, matchOutcome: outcomeOf(m.result), ...(wins + losses > 0 ? { gameWins: wins, gameLosses: losses } : {}) })
  })

  const played = new Map<string, Map<Format, number>>()
  for (const g of [...own, ...fromGames]) if (g.format) played.set(g.deckId, (played.get(g.deckId) ?? new Map()).set(g.format, (played.get(g.deckId)?.get(g.format) ?? 0) + 1))
  const mostPlayed = (id: string) => [...(played.get(id) ?? [])].sort((a, b) => b[1] - a[1])[0]?.[0]
  const decks = new Map<string, Deck>()
  for (const d of docs.decks) {
    const deck = deckFromLive(d, cards, str(d.arenaDeckId) ? mostPlayed(str(d.arenaDeckId)!) : undefined)
    if (deck) decks.set(deck.id, deck)
  }

  const withGames = new Set([...own, ...fromGames].map((g) => g.matchId ?? g.id))
  const fromMatches = docs.matches.flatMap((m) => {
    if (withGames.has(str(m.matchId) ?? '')) return []
    const r = matchOnly(m, decks.get(str(m.arenaDeckId) ?? ''))
    return r ? [r] : []
  })

  // A game whose deck was never stored still counts: under a deck of its own.
  for (const d of read.decks) if (!decks.has(d.id)) decks.set(d.id, d)
  for (const g of fromMatches) {
    if (!decks.has(g.deckId)) {
      const m = byMatch.get(g.id)
      decks.set(g.deckId, { id: g.deckId, name: str(m?.arenaDeckName) ?? `${g.eventName ?? 'Event'} deck`, format: g.format ?? 'Standard', colors: [], cards: [], source: 'arena' })
    }
  }

  const matches = [...own, ...fromGames, ...fromMatches].sort((a, b) => a.playedAt.localeCompare(b.playedAt) || (a.gameNo ?? 1) - (b.gameNo ?? 1))
  return { decks: [...decks.values()], matches, ranks: ranksFromUser(docs.user) }
}

/** Every Arena card id the documents name (to look up before `fromLive`). */
export function cardIdsIn(docs: LiveDocs): number[] {
  const ids = new Set<number>()
  const add = (v: unknown) => { if (num(v) != null) ids.add(num(v)!) }
  for (const d of docs.decks) {
    for (const c of [...cardLines(d.mainboard), ...cardLines(d.sideboard), ...cardLines(isObj(d.lab) ? d.lab.commander : undefined)]) ids.add(c.grpId)
  }
  for (const r of docs.games.map(gameRecord)) {
    if (labGame(r)) continue
    for (const k of ['cards_seen', 'opening_hand', 'opp_cards']) for (const id of Array.isArray(r[k]) ? (r[k] as unknown[]) : []) add(id)
  }
  return [...ids]
}

// ---------------------------------------------------------------------------
// Writing

/** Deck formats that mean the same in Arena's deck `Format` and the Lab's groups. */
const SHARED_DECK_FORMATS: readonly Format[] = ['Standard', 'Historic', 'Pioneer', 'Timeless']

/** A card line; no name when the card list could not name it (the live app then shows its own). */
const line = (c: CardEntry) => clean({ grpId: c.grpId!, count: c.count, name: /^(Unknown card|Card) #\d+$/.test(c.name) ? undefined : c.name })
const withId = (l: CardEntry[] = []) => l.filter((c) => c.grpId != null)

/** What only the Lab knows about a deck: the `lab` map of an arenaDecks document. */
export function labBlock(deck: Deck): Doc {
  const commander = withId(deck.cards).filter((c) => c.commander)
  return clean({
    v: LAB_V,
    format: deck.format,
    colors: deck.colors,
    hidden: deck.hidden,
    deletedInArena: deck.deletedInArena,
    history: deck.history,
    commander: commander.length ? commander.map((c) => ({ grpId: c.grpId!, count: c.count })) : undefined,
  })
}

/**
 * A Lab deck as a whole arenaDecks document (ArenaDeck.toMap's fields; the Lab's own under `lab`),
 * for a deck the account does not hold yet. `lab.mapped` marks the document as the Lab's own making.
 * A deck the live app stored is not rewritten like this: see `sameDeckContent` and `labBlock`.
 */
export function deckToLive(deck: Deck): Doc {
  return clean({
    arenaDeckId: deck.id,
    name: deck.name,
    format: SHARED_DECK_FORMATS.includes(deck.format) ? deck.format : undefined,
    mainboard: withId(deck.cards).filter((c) => !c.commander).map(line),
    sideboard: withId(deck.sideboard).map(line),
    lastUpdated: deck.updatedAt,
    lab: { ...labBlock(deck), mapped: true },
  })
}

/** Whether a stored deck document already holds this deck's list: same name, cards and edit time (the live app's `sameArenaDeck`, without Arena's format). */
export function sameDeckContent(deck: Deck, stored: Doc): boolean {
  const ids = (l: { grpId?: number; count: number }[]) => l.map((c) => `${c.grpId}x${c.count}`).join(',')
  const time = (v: unknown) => (typeof v === 'string' ? Date.parse(v) : NaN)
  const edited = time(deck.updatedAt)
  return (
    deck.name === stored.name &&
    ids(withId(deck.cards).filter((c) => !c.commander)) === ids(cardLines(stored.mainboard)) &&
    ids(withId(deck.sideboard)) === ids(cardLines(stored.sideboard)) &&
    (Number.isNaN(edited) || edited === time(stored.lastUpdated))
  )
}

const startOf = (g: MatchResult) => (g.minutes && Number.isFinite(Date.parse(g.playedAt)) ? new Date(Date.parse(g.playedAt) - g.minutes * 60_000).toISOString() : undefined)

/** The Lab's games as arenaMatches documents: one per match (MatchResult.toMap's fields). `savedAt` is the store's. */
export function matchesToLive(games: MatchResult[], deckName: (deckId: string) => string | undefined): Doc[] {
  const by = new Map<string, MatchResult[]>()
  for (const g of games) by.set(g.matchId ?? g.id, [...(by.get(g.matchId ?? g.id) ?? []), g])
  return [...by].map(([matchId, list]) => {
    const sorted = [...list].sort((a, b) => (a.gameNo ?? 1) - (b.gameNo ?? 1))
    const first = sorted[0]
    const last = sorted[sorted.length - 1]
    const gameWins = first.gameWins ?? sorted.filter((g) => g.won && !g.draw).length
    const gameLosses = first.gameLosses ?? sorted.filter((g) => !g.won && !g.draw).length
    const result = first.matchOutcome ?? (gameWins > gameLosses ? 'win' : gameWins < gameLosses ? 'loss' : 'draw')
    return clean({
      matchId,
      result,
      arenaDeckId: isMadeUpDeckId(first.deckId) ? undefined : first.deckId,
      arenaDeckName: deckName(first.deckId),
      opponent: first.opponentName,
      eventId: first.eventId,
      onPlay: first.onPlay,
      gameWins,
      gameLosses,
      startedAt: startOf(first),
      endedAt: last.playedAt,
    })
  })
}

/** The Lab's format as the live app labels it in a game (GameFormat.label). */
function liveFormatLabel(g: MatchResult, deck?: Deck): string {
  const f = g.format ?? deck?.format
  if (f === 'Brawl') return g.brawlVariant ?? 'Standard Brawl'
  if (f === 'Other') return 'Other constructed'
  return f ?? 'Unknown'
}

/**
 * A Lab game as the live app's game map (its field names, for what the Lab
 * knows), with the whole Lab record under `lab`. `existing`: the map the live
 * app already stored for this game, which is kept and only gains `lab`.
 * Null for a record that stands for a whole match (the log gave no games):
 * those live in arenaMatches only.
 */
export function gameToLive(g: MatchResult, deck?: Deck, existing?: Doc): { id: string; record: Doc } | null {
  if (g.gameNo == null) return null
  const matchId = g.matchId ?? g.id
  const id = gameDocId(matchId, g.gameNo)
  const game = clean({ ...g })
  // `mapped`: the live-named fields below are the Lab's own reading, so the Lab may rewrite them.
  // A map the live app stored has no such mark: its fields stay as they are.
  const fromLiveApp = existing && !(isObj(existing.lab) && existing.lab.mapped === true)
  if (fromLiveApp) return { id, record: fit({ ...existing, lab: { v: LAB_V, game } }) }
  const lab = { v: LAB_V, mapped: true, game }
  const bo = g.bo ?? 'Bo1'
  // The list the game was played with is known for game 1 of a deck last edited before the game.
  const listKnown = g.gameNo === 1 && !!deck?.updatedAt && deck.updatedAt <= (startOf(g) ?? g.playedAt)
  const copies = (l: CardEntry[] = []) => withId(l).flatMap((c) => Array.from({ length: c.count }, () => c.grpId!))
  const commander = deck?.cards.find((c) => c.commander)?.grpId
  return {
    id,
    record: fit(clean({
      match_id: matchId,
      game_number: g.gameNo,
      event: g.eventId,
      format: liveFormatLabel(g, deck),
      match_type: bo,
      ranked: /ladder/i.test(g.eventId ?? ''),
      best_of: bo === 'Bo3' ? 3 : 1,
      event_name: g.eventName,
      commander_grp_id: listKnown ? commander : undefined,
      commander_name: g.commander,
      deck_id: isMadeUpDeckId(g.deckId) ? undefined : g.deckId,
      deck_name: deck?.name,
      deck_cards: listKnown ? copies(deck!.cards.filter((c) => !c.commander)) : undefined,
      deck_side: listKnown ? copies(deck!.sideboard) : undefined,
      opponent: g.opponentName,
      started_at: startOf(g),
      ended_at: g.playedAt,
      on_play: g.onPlay ?? null,
      won: g.draw ? null : g.won,
      // Arena's result for the match, on every game of it (the live app's dashboard and streaks read this).
      match_won: g.matchOutcome === 'win' ? true : g.matchOutcome === 'loss' ? false : undefined,
      complete: true,
      end_reason: g.endReason,
      opponent_conceded: g.won && !g.draw && g.endReason === 'Concede',
      i_conceded: !g.won && !g.draw && g.endReason === 'Concede',
      turns: g.gameTurns,
      my_turns: g.turns,
      mulligans: g.keptCards != null ? Math.max(0, 7 - g.keptCards) : undefined,
      opening_lands: g.landsInOpener,
      lab,
    })),
  }
}

/** A game document may not pass this (Firestore's limit is 1 MiB a document; the wrapper fields need a little). */
export const MAX_GAME_BYTES = 800_000

const bytes = (record: Doc) => new TextEncoder().encode(JSON.stringify(record)).length

/** Keeps a game map under the size limit: the Lab's turn-by-turn timeline goes first, then its whole `lab` block. */
function fit(record: Doc): Doc {
  if (bytes(record) <= MAX_GAME_BYTES) return record
  const lab = record.lab
  if (isObj(lab) && isObj(lab.game) && 'timeline' in lab.game) {
    const { timeline: _t, ...game } = lab.game
    const lighter = { ...record, lab: { ...lab, game } }
    if (bytes(lighter) <= MAX_GAME_BYTES) return lighter
  }
  const { lab: _l, ...bare } = record
  return bare
}

/** An arenaGames document for a game map, as the live store wraps it. `savedAt` (server time) is the store's. */
export function gameDocFields(record: Doc): Doc {
  return {
    data: JSON.stringify(record),
    ended_at: record.ended_at ?? null,
    deck_name: record.deck_name ?? null,
    format: record.format ?? null,
    match_type: record.match_type ?? null,
    complete: record.complete === true,
  }
}

/** The newest rank of each ladder as the live `rank` field (PlayerRank.toMap); undefined without one. */
export function rankToLive(ranks: readonly RankInfo[]): Doc | undefined {
  const c = currentRank(ranks, 'Constructed')
  const l = currentRank(ranks, 'Limited')
  if (!c && !l) return undefined
  const one = (r?: RankInfo) => (r ? clean({ tier: r.tier, level: r.level, step: r.step, percentile: r.mythicPercent, place: r.mythicPlace, won: r.won ?? 0, lost: r.lost ?? 0 }) : undefined)
  const at = [c?.at, l?.at].filter((x): x is string => !!x).sort().pop()
  return clean({ constructed: one(c), limited: one(l), seasonOrdinal: c?.season, updatedAt: at })
}

/** One users/{uid}/syncs entry (LogArchive.syncEntry). */
export function syncEntry(sync: SyncMeta, n: { decksSeen: number; matchesSeen: number; newMatches: number }): Doc {
  return { at: sync.at, source: sync.source, logsRead: sync.logsRead, decksSeen: n.decksSeen, matchesSeen: n.matchesSeen, newMatches: n.newMatches, detailedLogsEnabled: sync.detailedLogsEnabled }
}

/**
 * The fields a sync merges into users/{uid} (LogArchive.userDocUpdate). The
 * store adds `arenaAccounts` (an array union of the player id). `labRanks`
 * is the Lab's own: its rank history by season.
 */
export function userDocUpdate(sync: SyncMeta, entry: Doc, totals: { totalMatches: number; totalDecks: number }, ranks: readonly RankInfo[] = []): Doc {
  return clean({
    arenaPlayerName: sync.playerName,
    arenaPlayerId: sync.playerId,
    lastLogSyncAt: sync.at,
    lastLogSyncSource: sync.source,
    lastLogSync: entry,
    archiveMatchCount: totals.totalMatches,
    archiveDeckCount: totals.totalDecks,
    arenaAccountTags: sync.playerId ? clean({ [sync.playerId]: sync.playerName }) : undefined,
    rank: rankToLive(ranks),
    labRanks: ranks.length ? ranks.map((r) => clean({ ...r })) : undefined,
    logFingerprints: sync.fingerprints && Object.keys(sync.fingerprints).length ? stamped(sync.fingerprints, sync.at) : undefined,
  })
}

/** The most of the Lab's own entries users/{uid}.logFingerprints keeps (one per Arena session read). */
export const LAB_FINGERPRINTS_KEPT = 50
/** A print the Lab wrote (`lab<n>:…`); live's start `p<parser>:`. */
const isLabPrint = (v: unknown): v is string => typeof v === 'string' && /^lab\d+:/.test(v)
/** The Lab's prints carry the Sync's time after `@` (to keep the newest; nothing reads it back). */
const stamped = (prints: Record<string, string>, at: string) => Object.fromEntries(Object.entries(prints).map(([k, v]) => [k, `${v}@${at}`]))

/**
 * users/{uid}.logFingerprints as a Sync writes it whole (live writes it whole too): live's entries
 * as they are (a log the old app parsed itself keeps its entry, so it doesn't read it again), this
 * Sync's, and the newest of the Lab's earlier ones, at most `LAB_FINGERPRINTS_KEPT` Lab entries.
 */
export function fingerprintsToLive(existing: unknown, fresh: Record<string, string>, at: string): Doc {
  const live: Doc = {}
  const lab: [string, string][] = []
  for (const [k, v] of Object.entries(isObj(existing) ? existing : {})) {
    if (isLabPrint(v)) {
      if (!(k in fresh)) lab.push([k, v])
    } else live[k] = v
  }
  const time = (v: string) => v.slice(v.lastIndexOf('@') + 1)
  lab.sort((a, b) => (time(b[1]) < time(a[1]) ? -1 : time(b[1]) > time(a[1]) ? 1 : 0))
  const mine = Object.entries(stamped(fresh, at)).filter(([k]) => !(k in live))
  return { ...live, ...Object.fromEntries([...mine, ...lab].slice(0, LAB_FINGERPRINTS_KEPT)) }
}
