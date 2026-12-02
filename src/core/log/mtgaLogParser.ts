/**
 * Parses Arena `Player.log` files (Detailed Logs / Plugin Support on).
 * A TypeScript port of the live app's mtga_log_parser.dart: single pass,
 * pure (no DOM or React), never throws on malformed input.
 */
import { classifyEvent } from './eventFormat'
import { JsonBlockScanner } from './jsonBlockScanner'
import { GameLogReader, dedupeGames } from './gameLog'
import { timestampFromEpoch, timestampFromLine } from './logTimestamp'
import type { ArenaGame } from './gameLog'
import type { ArenaCard, ArenaDeck, ArenaMatch, LadderRank, MatchOutcome, ParsedLog, PlayerRank } from './types'

type Json = Record<string, unknown>
const isMap = (v: unknown): v is Json => typeof v === 'object' && v !== null && !Array.isArray(v)
const isStr = (v: unknown): v is string => typeof v === 'string'
const isNum = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v)
const iso = (d: Date | null | undefined) => (d ? d.toISOString() : undefined)

const CHALLENGE_OPPONENT = /^CC_[A-Za-z0-9]+_[A-Za-z]+\d*_Opp$/

/** Arena's own decks: localisation-key names, `Decks/` descriptions, Color Challenge opponents. */
export function isArenaProvidedRaw(rawName: string, description?: string): boolean {
  const name = rawName.trim()
  return name.startsWith('?=?') || CHALLENGE_OPPONENT.test(name) || (description != null && description.startsWith('Decks/'))
}

/** Whether the player built the deck (vs a deck Arena handed out). */
export function isPlayerCreated(deck: ArenaDeck): boolean {
  const n = deck.name.trim()
  return !deck.arenaProvided && !n.endsWith('(Precon)') && !n.startsWith('?=?') && !CHALLENGE_OPPONENT.test(n)
}

/** `?=?Loc/Decks/Precon/Precon_EPP_BG_Elves` → `EPP BG Elves (Precon)`; other names trimmed. */
export function readableDeckName(raw: string): string {
  const name = raw.trim()
  if (!name.startsWith('?=?')) return name
  const path = name.substring(3)
  const slash = path.lastIndexOf('/')
  let last = slash >= 0 ? path.substring(slash + 1) : path
  const isPrecon = path.toLowerCase().includes('precon')
  last = last
    .replace(/^precon_/i, '')
    .replace(/_/g, ' ')
    .replace(/([a-z])([A-Z])/g, '$1 $2')
    .replace(/\s+/g, ' ')
    .trim()
  if (!last || last.toLowerCase() === 'loc') return name
  return isPrecon ? `${last} (Precon)` : last
}

class DeckBuilder {
  name?: string
  format?: string
  main?: ArenaCard[]
  side?: ArenaCard[]
  commander?: ArenaCard[]
  companions?: ArenaCard[]
  lastUpdated?: Date
  arenaProvided = false
  limitedEvent?: string
  readonly id: string
  constructor(id: string) {
    this.id = id
  }

  event(eventId: string) {
    if (classifyEvent(eventId).limitedPool) this.limitedEvent = eventId
  }
  rawName(name: string, description?: unknown) {
    if (isArenaProvidedRaw(name, isStr(description) ? description : undefined)) this.arenaProvided = true
    this.name = readableDeckName(name)
  }
  private displayName(): string {
    const n = this.name
    const ev = this.limitedEvent
    if (ev && (!n || n.startsWith('?=?'))) return `${classifyEvent(ev).displayName} deck`
    return n || 'Unnamed deck'
  }
  build(): ArenaDeck {
    return {
      id: this.id,
      name: this.displayName(),
      format: this.format ?? (this.limitedEvent ? 'Limited' : undefined),
      mainboard: this.main ?? [],
      sideboard: this.side ?? [],
      ...(this.commander?.length ? { commander: this.commander } : {}),
      ...(this.companions?.length ? { companions: this.companions } : {}),
      lastUpdated: iso(this.lastUpdated),
      arenaProvided: this.arenaProvided && !this.limitedEvent,
      limitedEvent: this.limitedEvent,
    }
  }
}

class MatchBuilder {
  players: Json[] = []
  eventId?: string
  deckId?: string
  startedAt?: Date
  endedAt?: Date
  results?: Json[]
  completed = false
  greSeat?: number
  firstActive?: number
  dieWinner?: number
  deckCards?: number[]
  readonly matchId: string
  constructor(matchId: string) {
    this.matchId = matchId
  }
  get needsGre() {
    return this.greSeat == null || this.firstActive == null || this.deckCards == null
  }
}

const HEADER_RE = /(==>|<==)\s*([A-Za-z][A-Za-z0-9_.]*)/
const TAG_LINE_RE = /^\[[A-Za-z][A-Za-z0-9 _-]*\]/
const KEYWORDS = ['authenticateResponse', 'matchGameRoomStateChangedEvent', 'Deck', 'Course', 'deck']
const SKIP_RECURSE = new Set(['Summary', 'Deck', 'Decks', 'decks', 'CourseDeck', 'CourseDeckSummary', 'DeckSummariesV2', 'DeckSummaries', 'request', 'Request', 'payload', 'Payload'])

function decode(text: string): unknown {
  try {
    return JSON.parse(text)
  } catch {
    return null
  }
}

function ladderRank(j: Json, prefix: string): LadderRank | undefined {
  const tier = j[`${prefix}Class`]
  if (!isStr(tier) || !tier || tier === 'None') return undefined
  const n = (k: string) => (isNum(j[prefix + k]) ? (j[prefix + k] as number) : undefined)
  return { season: n('SeasonOrdinal'), tier, level: n('Level'), step: n('Step'), percentile: n('Percentile'), place: n('LeaderboardPlace'), won: n('MatchesWon') ?? 0, lost: n('MatchesLost') ?? 0 }
}

function rankFromLog(j: Json, at?: Date): PlayerRank | undefined {
  const constructed = ladderRank(j, 'constructed')
  const limited = ladderRank(j, 'limited')
  if (!constructed && !limited) return undefined
  return { constructed, limited, seasonOrdinal: isNum(j.constructedSeasonOrdinal) ? j.constructedSeasonOrdinal : undefined, at: iso(at) }
}

/** Parses [{cardId, quantity}] or the legacy flat [grpId, count, ...]. */
function cards(v: unknown): ArenaCard[] | undefined {
  if (!Array.isArray(v)) return undefined
  const counts = new Map<number, number>()
  const add = (id: unknown, n: unknown) => {
    if (isNum(id) && isNum(n) && id > 0 && n > 0) counts.set(Math.trunc(id), (counts.get(Math.trunc(id)) ?? 0) + Math.trunc(n))
  }
  if (v.length && isNum(v[0])) {
    for (let i = 0; i + 1 < v.length; i += 2) add(v[i], v[i + 1])
  } else {
    for (const e of v) {
      if (!isMap(e)) continue
      add(e.cardId ?? e.CardId ?? e.grpId ?? e.GrpId ?? e.Id ?? e.id ?? e.arenaId, e.quantity ?? e.Quantity ?? e.count ?? e.Count)
    }
  }
  return [...counts].map(([grpId, count]) => ({ grpId, count }))
}

const bareName = (s: string) => (s.includes('#') ? s.substring(0, s.indexOf('#')) : s).trim().toLowerCase()

/** The parser fed a line at a time, so a growing log can be parsed piece by piece. `result()` never changes state. */
export class MtgaLogState {
  private scanner = new JsonBlockScanner()
  private failed = false
  private lines = 0
  private sawApi = false
  private lastTs?: Date
  private rank?: PlayerRank
  private pendingHeader?: string
  private pendingHeaderTtl = 0
  private blockHeader?: string
  private playerName?: string
  private playerId?: string
  private decks = new Map<string, DeckBuilder>()
  private eventDecks = new Map<string, string>()
  private lastDeckId?: string
  private matches = new Map<string, MatchBuilder>()
  private current?: MatchBuilder
  /** Decks at the last login and since (null until a login list is seen). */
  private sessionDecks: Set<string> | null = null
  private deleted = new Set<string>()
  private games = new GameLogReader()
  /** What Arena wrote at the top of the log: DETAILED LOGS: ENABLED / DISABLED. */
  private detailedHeader?: 'on' | 'off'

  line(raw: string): void {
    if (this.failed) return
    try {
      this.lineInner(raw)
    } catch {
      this.failed = true // never throw: keep what was gathered
    }
  }

  private lineInner(raw: string) {
    this.lines++
    const l = raw.endsWith('\r') ? raw.slice(0, -1) : raw
    if (this.scanner.inBlock) {
      if (this.looksLikeNewEntry(l)) {
        this.scanner.reset() // previous block was truncated
      } else {
        for (const b of this.scanner.feed(l)) this.block(b, this.blockHeader)
        return
      }
    }
    const ts = timestampFromLine(l)
    if (ts) this.lastTs = ts
    if (l.startsWith('DETAILED LOGS: ')) this.detailedHeader = l.includes('DISABLED') ? 'off' : l.includes('ENABLED') ? 'on' : this.detailedHeader

    let start = 0
    const h = l.includes('==>') || l.includes('<==') ? HEADER_RE.exec(l) : null
    if (h) {
      this.pendingHeader = h[2]
      this.pendingHeaderTtl = 3
      start = h.index + h[0].length
    } else if (this.pendingHeaderTtl > 0) {
      this.pendingHeaderTtl--
      if (this.pendingHeaderTtl === 0) this.pendingHeader = undefined
    }
    if (l.indexOf('{', start) < 0) return
    this.blockHeader = this.pendingHeader
    const blocks = this.scanner.feed(l, start)
    if (blocks.length || this.scanner.inBlock) {
      this.pendingHeader = undefined
      this.pendingHeaderTtl = 0
    }
    for (const b of blocks) this.block(b, this.blockHeader)
  }

  private looksLikeNewEntry(l: string): boolean {
    if (!l) return false
    if (l[0] === '{') return true
    if (l[0] === '[' && TAG_LINE_RE.test(l)) return true
    return l.includes('==> ') || l.startsWith('<== ')
  }

  private block(text: string, header?: string) {
    if (header) this.sawApi = true
    if (header && /delete.?deck/i.test(header)) {
      this.deleteRequest(text)
      return
    }
    if (header === 'StartHook' && text.includes('DeckSummaries')) {
      const j = decode(text)
      // The login response lists every deck the account has: a fresh full list.
      if (isMap(j) && (Array.isArray(j.DeckSummaries) || Array.isArray(j.DeckSummariesV2))) this.sessionDecks = new Set()
    }
    if (text.includes('"constructedClass"') || text.includes('"limitedClass"')) {
      const j = decode(text)
      if (isMap(j)) this.rank = rankFromLog(j, this.lastTs) ?? this.rank
      // The login message can carry the rank and the deck list together: read its decks too,
      // or the list it just reset would hold only decks seen later (the ones played).
      if (!text.includes('DeckSummaries') && !text.includes('"Decks"')) return
    }
    if (text.includes('greToClientEvent')) {
      this.sawApi = true
      const j = decode(text)
      if (!isMap(j) || !isMap(j.greToClientEvent)) return
      this.games.gre(j.greToClientEvent, this.lastTs)
      const cur = this.current
      if (cur && cur.needsGre) this.gre(j.greToClientEvent, cur)
      return
    }
    if (text.includes('ClientMessageType_SubmitDeckResp')) {
      // The client's answer between games of a Bo3: the 60 it chose for the next game.
      // Returning here is safe: a client-to-GRE message carries only the client's game action (no rank,
      // deck list, room state or login data, which the walk below reads), so nothing else is skipped
      // (see lesson other-log-parser-combined-messages).
      const j = decode(text)
      if (isMap(j)) this.games.client(j)
      return
    }
    if (!KEYWORDS.some((k) => text.includes(k))) return
    const j = decode(text)
    if (isMap(j)) this.walk(j, 0)
  }

  private walk(m: Json, depth: number) {
    if (depth > 6) return
    try {
      this.walkInner(m, depth)
    } catch {
      /* skip bad shapes */
    }
  }

  private walkInner(m: Json, depth: number) {
    const auth = m.authenticateResponse
    if (isMap(auth)) {
      this.sawApi = true
      if (isStr(auth.clientId) && auth.clientId) this.playerId = auth.clientId
      if (isStr(auth.screenName) && auth.screenName) this.playerName = auth.screenName
    }
    const room = m.matchGameRoomStateChangedEvent
    if (isMap(room)) {
      this.sawApi = true
      this.roomEvent(room, m.timestamp)
      return
    }
    for (const key of ['request', 'Request', 'payload', 'Payload']) {
      const v = m[key]
      if (isStr(v)) {
        const t = v.trimStart()
        if (t.startsWith('{')) {
          const inner = decode(t)
          if (isMap(inner)) this.walk(inner, depth + 1)
        }
      } else if (isMap(v)) this.walk(v, depth + 1)
    }
    for (const key of ['DeckSummariesV2', 'DeckSummaries']) {
      const v = m[key]
      if (Array.isArray(v)) for (const s of v) if (isMap(s)) this.summary(s)
    }
    const summary = m.Summary
    const deck = m.Deck
    if (isMap(summary) && isStr(summary.DeckId)) {
      const id = this.summary(summary, isMap(deck) ? deck : undefined)
      if (id) {
        this.lastDeckId = id
        const ev = m.EventName
        if (isStr(ev) && ev) {
          this.eventDecks.set(ev, id)
          this.decks.get(id)?.event(ev)
        }
      }
    }
    const cSummary = m.CourseDeckSummary
    if (isMap(cSummary) && isStr(cSummary.DeckId)) {
      const cDeck = m.CourseDeck
      const id = this.summary(cSummary, isMap(cDeck) ? cDeck : undefined)
      const ev = m.InternalEventName ?? m.EventName
      if (id && isStr(ev) && ev) {
        this.eventDecks.set(ev, id)
        this.decks.get(id)?.event(ev)
      }
    }
    const decksV = m.Decks ?? m.decks
    if (isMap(decksV)) {
      for (const [k, v] of Object.entries(decksV)) if (isMap(v)) this.deckBody(k, v)
    } else if (Array.isArray(decksV)) {
      for (const d of decksV) if (isMap(d)) this.legacyDeck(d)
    }
    if ((Array.isArray(m.mainDeck) || Array.isArray(m.MainDeck)) && (isStr(m.id) || isStr(m.DeckId))) this.legacyDeck(m)

    for (const [k, v] of Object.entries(m)) {
      if (SKIP_RECURSE.has(k)) continue
      if (isMap(v)) this.walk(v, depth + 1)
      else if (Array.isArray(v) && v.length && isMap(v[0])) for (const e of v) if (isMap(e)) this.walk(e, depth + 1)
    }
  }

  /** `==> Deck_DeleteDeck {"request":"{\"DeckId\":\"…\"}"}`: the player deleted a deck. */
  private deleteRequest(text: string) {
    const j = decode(text)
    if (!isMap(j)) return
    let body: unknown = j
    for (const k of ['request', 'Request', 'payload', 'Payload']) {
      const v = j[k]
      if (isStr(v) && v.trimStart().startsWith('{')) body = decode(v)
      else if (isMap(v)) body = v
    }
    const id = isMap(body) ? body.DeckId ?? body.deckId ?? body.Id : undefined
    if (!isStr(id) || !id) return
    this.deleted.add(id)
    this.sessionDecks?.delete(id)
  }

  private builder(id: string): DeckBuilder {
    this.sessionDecks?.add(id)
    this.deleted.delete(id)
    let b = this.decks.get(id)
    if (!b) {
      b = new DeckBuilder(id)
      this.decks.set(id, b)
    }
    return b
  }

  private summary(s: Json, body?: Json): string | undefined {
    const id = s.DeckId ?? s.Id
    if (!isStr(id) || !id) return undefined
    const b = this.builder(id)
    if (isStr(s.Name) && s.Name.trim()) b.rawName(s.Name, s.Description)
    let format: string | undefined
    let updated: Date | undefined
    if (Array.isArray(s.Attributes)) {
      for (const a of s.Attributes) {
        if (!isMap(a)) continue
        const n = a.name ?? a.Name
        const v = a.value ?? a.Value
        if (!isStr(v)) continue
        if (n === 'Format') format = v
        if (n === 'LastUpdated') {
          const d = new Date(v)
          if (!Number.isNaN(d.getTime())) updated = d
        }
      }
    }
    if (!format && isStr(s.Format) && s.Format) format = s.Format
    if (format) b.format = format
    if (updated) b.lastUpdated = updated
    if (body) this.applyCards(b, body)
    return id
  }

  private deckBody(id: string, body: Json) {
    const b = this.builder(id)
    const name = body.Name ?? body.name
    if (isStr(name) && name.trim()) b.rawName(name, body.Description ?? body.description)
    this.applyCards(b, body)
  }

  private legacyDeck(d: Json) {
    const id = d.id ?? d.Id ?? d.DeckId
    if (!isStr(id) || !id) return
    const b = this.builder(id)
    const name = d.name ?? d.Name
    if (isStr(name) && name.trim()) b.rawName(name, d.description ?? d.Description)
    const f = d.format ?? d.Format
    if (isStr(f) && f) b.format = f
    const lu = d.lastUpdated ?? d.LastUpdated
    if (isStr(lu)) {
      const dt = new Date(lu)
      if (!Number.isNaN(dt.getTime())) b.lastUpdated = dt
    }
    this.applyCards(b, d)
  }

  private applyCards(b: DeckBuilder, body: Json) {
    const main = cards(body.MainDeck ?? body.mainDeck)
    if (main) {
      b.main = main
      b.side = cards(body.Sideboard ?? body.sideboard ?? body.SideBoard) ?? []
      // Brawl keeps its commander apart from the main deck.
      b.commander = cards(body.CommandZone ?? body.commandZone) ?? []
      b.companions = cards(body.Companions ?? body.companions) ?? []
      b.lastUpdated ??= this.lastTs
    }
  }

  private roomEvent(room: Json, timestamp: unknown) {
    const info = room.gameRoomInfo
    if (!isMap(info)) return
    const config = isMap(info.gameRoomConfig) ? info.gameRoomConfig : undefined
    const fmr = isMap(info.finalMatchResult) ? info.finalMatchResult : undefined
    let matchId = config?.matchId
    if (!isStr(matchId) && fmr) matchId = fmr.matchId
    if (!isStr(matchId) || !matchId) return
    const ts = timestampFromEpoch(timestamp) ?? this.lastTs
    let mb = this.matches.get(matchId)
    if (!mb) {
      mb = new MatchBuilder(matchId)
      this.matches.set(matchId, mb)
    }
    const players = config?.reservedPlayers
    if (Array.isArray(players) && players.length) mb.players = players.filter(isMap)
    mb.eventId ??= this.eventIdFor(mb, config)

    if (info.stateType === 'MatchGameRoomStateType_Playing') {
      mb.startedAt ??= ts
      this.assignDeck(mb)
      this.current = mb
    } else if (info.stateType === 'MatchGameRoomStateType_MatchCompleted') {
      mb.endedAt = ts
      this.assignDeck(mb)
      if (Array.isArray(fmr?.resultList)) mb.results = (fmr.resultList as unknown[]).filter(isMap)
      mb.completed = true
      if (this.current === mb) this.current = undefined
    }
  }

  private eventIdFor(mb: MatchBuilder, config?: Json): string | undefined {
    const e = this.localPlayer(mb)?.eventId
    if (isStr(e) && e) return e
    for (const p of mb.players) if (isStr(p.eventId) && p.eventId) return p.eventId
    return isStr(config?.eventId) && config.eventId ? config.eventId : undefined
  }

  private assignDeck(mb: MatchBuilder) {
    if (mb.deckId) return
    const fromEvent = mb.eventId ? this.eventDecks.get(mb.eventId) : undefined
    mb.deckId = fromEvent ?? this.lastDeckId
  }

  private localPlayer(mb: MatchBuilder): Json | undefined {
    if (!mb.players.length) return undefined
    if (this.playerId) {
      const p = mb.players.find((p) => p.userId === this.playerId)
      if (p) return p
    }
    if (this.playerName) {
      const want = bareName(this.playerName)
      const p = mb.players.find((p) => isStr(p.playerName) && bareName(p.playerName) === want)
      if (p) return p
    }
    if (mb.greSeat != null) return mb.players.find((p) => p.systemSeatId === mb.greSeat)
    return undefined
  }

  private gre(ev: Json, mb: MatchBuilder) {
    const msgs = ev.greToClientMessages
    if (!Array.isArray(msgs)) return
    for (const msg of msgs) {
      if (!isMap(msg)) continue
      const seats = msg.systemSeatIds
      if (mb.greSeat == null && Array.isArray(seats) && seats.length === 1 && isNum(seats[0])) mb.greSeat = seats[0]
      const type = msg.type
      if (type === 'GREMessageType_ConnectResp' && !mb.deckCards) {
        const cr = msg.connectResp
        const dm = isMap(cr) ? cr.deckMessage : undefined
        const dc = isMap(dm) ? dm.deckCards : undefined
        if (Array.isArray(dc)) mb.deckCards = dc.filter(isNum)
      } else if (type === 'GREMessageType_DieRollResultsResp' && mb.dieWinner == null) {
        const dr = msg.dieRollResultsResp
        const rolls = isMap(dr) ? dr.playerDieRolls : undefined
        if (Array.isArray(rolls)) {
          let best: number | undefined
          let bestSeat: number | undefined
          for (const r of rolls) {
            if (!isMap(r) || !isNum(r.rollValue) || !isNum(r.systemSeatId)) continue
            if (best == null || r.rollValue > best) {
              best = r.rollValue
              bestSeat = r.systemSeatId
            }
          }
          mb.dieWinner = bestSeat
        }
      } else if (type === 'GREMessageType_GameStateMessage' && mb.firstActive == null) {
        const gsm = msg.gameStateMessage
        if (!isMap(gsm)) continue
        const gi = gsm.gameInfo
        const gameNumber = isMap(gi) ? gi.gameNumber : undefined
        if (isNum(gameNumber) && gameNumber !== 1) continue
        const ti = gsm.turnInfo
        if (!isMap(ti)) continue
        if (ti.turnNumber === 1 && isNum(ti.activePlayer)) mb.firstActive = ti.activePlayer
      }
    }
  }

  private buildMatch(mb: MatchBuilder): ArenaMatch | null {
    const results = mb.results
    if (!mb.completed || !results?.length) return null
    const local = this.localPlayer(mb)
    const localSeat = isNum(local?.systemSeatId) ? (local.systemSeatId as number) : mb.greSeat
    const team = isNum(local?.teamId) ? (local.teamId as number) : localSeat
    if (team == null) return null

    let opponent: string | undefined
    for (const p of mb.players) {
      if (p === local) continue
      const t = isNum(p.teamId) ? p.teamId : isNum(p.systemSeatId) ? p.systemSeatId : undefined
      if (t === team) continue
      if (isStr(p.playerName) && p.playerName) {
        opponent = p.playerName
        break
      }
    }
    let wins = 0
    let losses = 0
    let outcome: MatchOutcome | undefined
    const gameResults: { outcome: MatchOutcome; reason?: string }[] = []
    for (const r of results) {
      const winner = isNum(r.winningTeamId) ? r.winningTeamId : undefined
      // A draw: ResultType_Draw, or winningTeamId 0 (no team won), as GameLogReader reads it.
      const isDraw = r.result === 'ResultType_Draw' || winner === 0
      if (r.scope === 'MatchScope_Game') {
        const reason = isStr(r.reason) ? r.reason.replace('ResultReason_', '') : undefined
        gameResults.push({ outcome: isDraw || winner == null ? 'draw' : winner === team ? 'win' : 'loss', ...(reason ? { reason } : {}) })
        if (isDraw || winner == null) continue
        if (winner === team) wins++
        else losses++
      } else if (r.scope === 'MatchScope_Match') {
        if (isDraw) outcome = 'draw'
        else if (winner != null) outcome = winner === team ? 'win' : 'loss'
      }
    }
    const matchScopeOutcome = outcome
    outcome ??= wins > losses ? 'win' : losses > wins ? 'loss' : 'draw'
    let onPlay: boolean | undefined
    if (localSeat != null) {
      if (mb.firstActive != null) onPlay = mb.firstActive === localSeat
      else if (mb.dieWinner != null) onPlay = mb.dieWinner === localSeat
    }
    const deckId = this.refineDeck(mb)
    return {
      matchId: mb.matchId,
      outcome,
      ...(matchScopeOutcome ? { matchScopeOutcome } : {}),
      deckId,
      deckName: deckId ? this.decks.get(deckId)?.build().name : undefined,
      opponentName: opponent,
      eventId: mb.eventId,
      onPlay,
      gameWins: wins,
      gameLosses: losses,
      gameResults,
      startedAt: iso(mb.startedAt),
      endedAt: iso(mb.endedAt),
    }
  }

  /** If the game told us the exact card list, prefer a known deck matching it. */
  private refineDeck(mb: MatchBuilder): string | undefined {
    const dc = mb.deckCards
    if (!dc?.length) return mb.deckId
    const want = new Map<number, number>()
    for (const c of dc) want.set(c, (want.get(c) ?? 0) + 1)
    const same = (d: DeckBuilder) => !!d.main && d.main.length === want.size && d.main.every((e) => want.get(e.grpId) === e.count)
    const chosen = mb.deckId ? this.decks.get(mb.deckId) : undefined
    if (chosen && (!chosen.main || same(chosen))) return mb.deckId
    for (const d of [...this.decks.values()].reverse()) if (same(d)) return d.id
    return mb.deckId
  }

  /** What a full parse of the lines fed so far returns (a still-open block is ignored). */
  result(): ParsedLog {
    const out: ArenaMatch[] = []
    for (const mb of this.matches.values()) {
      try {
        const r = this.buildMatch(mb)
        if (r) out.push(r)
      } catch {
        /* skip malformed match */
      }
    }
    let name = this.playerName
    if (!name) {
      for (const mb of this.matches.values()) {
        const n = this.localPlayer(mb)?.playerName
        if (isStr(n) && n) {
          name = n
          break
        }
      }
    }
    const decks: Record<string, ArenaDeck> = {}
    for (const d of this.decks.values()) decks[d.id] = d.build()
    return {
      playerName: name, playerId: this.playerId, decks, matches: out, linesRead: this.lines, detailedLogsEnabled: this.sawApi, rank: this.rank,
      allDeckIds: this.sessionDecks ? [...this.sessionDecks] : undefined,
      deletedDeckIds: [...this.deleted],
      games: this.games.games(),
      detailedLogs: this.detailedHeader,
    }
  }
}

/** Parses a full log text. */
export function parseLog(content: string): ParsedLog {
  const s = new MtgaLogState()
  let start = 0
  while (start <= content.length) {
    let end = content.indexOf('\n', start)
    if (end < 0) end = content.length
    s.line(content.substring(start, end))
    start = end + 1
  }
  return s.result()
}

/** Merges Player-prev.log + Player.log results (pass oldest first; later wins, matches deduped by id). */
export function mergeLogs(logs: ParsedLog[]): ParsedLog {
  if (!logs.length) return { decks: {}, matches: [], linesRead: 0, detailedLogsEnabled: false, deletedDeckIds: [], games: [] }
  if (logs.length === 1) return logs[0]
  const out: ParsedLog = { decks: {}, matches: [], linesRead: 0, detailedLogsEnabled: false, deletedDeckIds: [], games: [] }
  const games = new Map<string, ArenaGame>()
  const deleted = new Set<string>()
  const matches = new Map<string, ArenaMatch>()
  for (const log of logs) {
    out.playerName = log.playerName ?? out.playerName
    out.playerId = log.playerId ?? out.playerId
    out.rank = log.rank ?? out.rank
    out.linesRead += log.linesRead
    out.detailedLogsEnabled ||= log.detailedLogsEnabled
    for (const d of Object.values(log.decks)) {
      const old = out.decks[d.id]
      out.decks[d.id] =
        old && !d.mainboard.length && old.mainboard.length
          ? { ...d, format: d.format ?? old.format, mainboard: old.mainboard, sideboard: old.sideboard, commander: old.commander, companions: old.companions, lastUpdated: d.lastUpdated ?? old.lastUpdated, arenaProvided: d.arenaProvided || old.arenaProvided }
          : d
    }
    for (const m of log.matches) matches.set(m.matchId, m)
    // A finished copy beats one cut off at the end of the older log; then the longer one.
    for (const g of log.games ?? []) {
      const k = `${g.matchId}#${g.gameNumber}`
      const old = games.get(k)
      games.set(k, old ? dedupeGames([old, g])[0] : g)
    }
    // The newest log says whether Detailed Logs is on now.
    out.detailedLogs = log.detailedLogs ?? out.detailedLogs
    // The newest login list wins; decks seen in later logs exist too.
    if (log.allDeckIds) out.allDeckIds = [...log.allDeckIds]
    else if (out.allDeckIds) out.allDeckIds = [...new Set([...out.allDeckIds, ...Object.keys(log.decks)])]
    for (const id of log.deletedDeckIds ?? []) deleted.add(id)
    for (const id of Object.keys(log.decks)) if (!(log.deletedDeckIds ?? []).includes(id)) deleted.delete(id)
  }
  out.deletedDeckIds = [...deleted]
  out.matches = [...matches.values()]
  out.games = [...games.values()]
  return out
}
