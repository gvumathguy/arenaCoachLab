/**
 * The game in progress, read from Arena's log as it grows, for the deck tracker
 * (a port of the live app's match_log.dart). Only what the player can know:
 * their own deck list for this game, Arena's count of their library, and their
 * own cards seen outside it (hand, battlefield, graveyard, exile, the stack).
 * The library's order is never read (a scry changes nothing here), and nothing
 * about the opponent's hand or library is kept. Pure; never throws on odd shapes.
 */
import { JsonBlockScanner } from './jsonBlockScanner'

type Json = Record<string, unknown>
const isMap = (v: unknown): v is Json => typeof v === 'object' && v !== null && !Array.isArray(v)
const arr = (v: unknown): unknown[] => (Array.isArray(v) ? v : [])
function int(v: unknown): number | undefined {
  if (typeof v === 'number') return Number.isFinite(v) ? Math.trunc(v) : undefined
  if (typeof v !== 'string' || !/^-?\d+$/.test(v.trim())) return undefined
  return Number.parseInt(v, 10)
}
function decode(text: string): Json | null {
  try {
    const v: unknown = JSON.parse(text)
    return isMap(v) ? v : null
  } catch {
    return null
  }
}
function count(cards: unknown): Map<number, number> | null {
  if (!Array.isArray(cards)) return null
  const out = new Map<number, number>()
  for (const c of cards) {
    const id = int(c)
    if (id != null) out.set(id, (out.get(id) ?? 0) + 1)
  }
  return out
}
const sum = (m: ReadonlyMap<number, number>) => {
  let n = 0
  for (const v of m.values()) n += v
  return n
}
const same = (a: ReadonlyMap<number, number>, b: ReadonlyMap<number, number>) => a.size === b.size && [...a].every(([k, v]) => b.get(k) === v)

/** One game as it happens. */
export interface MatchGameState {
  matchId: string
  /** "PremierDraft_DSK_20240924", "Play", or '' when the log didn't say. */
  eventId: string
  /** 1 for game 1; 2 and 3 in a best-of-three. */
  gameNumber: number
  /** Card id → copies in the deck this game (after sideboarding). Empty when the game's start wasn't read. */
  deck: ReadonlyMap<number, number>
  /** Card id → copies still in the library (cards with none left are absent). */
  remaining: ReadonlyMap<number, number>
  /** Cards in the library now, from Arena's own count (null before the first game state says). */
  libraryCount: number | null
  deckSize: number
  /** Cards left: Arena's count when known, else the deck less those seen. */
  left: number
  /**
   * How far the cards counted as left are from Arena's library count (0 when
   * they agree or Arena hasn't said). Above 0: a card of the player's is out
   * of the library where it can't be told which (face down, or under an id
   * the list doesn't have). Below 0: something was counted that never was in
   * the library. Either way the odds are approximate.
   */
  unaccounted: number
  /** The game ended (it stays on screen until the next one starts). */
  over: boolean
}

export interface MatchLogOptions {
  /**
   * The deck card a card id seen in play belongs to, when it isn't in the deck
   * under that id (another face of a card, by the card list's names).
   */
  faceOf?: (grpId: number, deck: ReadonlyMap<number, number>) => number | undefined
}

/** The player's own cards in these zones are known to be out of the library. */
const OUTSIDE = new Set(['ZoneType_Hand', 'ZoneType_Battlefield', 'ZoneType_Graveyard', 'ZoneType_Exile', 'ZoneType_Stack'])
const SCENE = 'Client.SceneChange '

interface Obj {
  grp: number
  /** The printed card's id, when Arena shows another face under `grp`. */
  overlay?: number
  owner: number
  /** A card (not a token or an ability), and not a copy of one. */
  card: boolean
}

function differs(a: MatchGameState | null, b: MatchGameState | null): boolean {
  if (!a || !b) return a !== b
  return a.matchId !== b.matchId || a.gameNumber !== b.gameNumber || a.libraryCount !== b.libraryCount || a.over !== b.over || a.eventId !== b.eventId || !same(a.remaining, b.remaining) || !same(a.deck, b.deck)
}

/**
 * Feed it log lines. `game` is the game in progress (or the last one), reset
 * at every new game, best-of-three games 2 and 3 included. `scene` is the last
 * screen Arena went to ("Home", "EventLanding", "Draft", …).
 */
export class MatchLogReader {
  private scanner = new JsonBlockScanner()
  private current: MatchGameState | null = null
  private lastScene: string | null = null
  /** Seat → event id, from the match room (each seat lists its own event). */
  private events = new Map<number, string>()
  private matchId = ''
  private seat: number | undefined
  private gameNumber = 0
  private deck: Map<number, number> = new Map()
  /** The list submitted between games (sideboarding): the next game's deck, from when that game starts. */
  private nextDeck: Map<number, number> | null = null
  private isOver = false
  /** A game state arrived before any said which game it is: the game began before the part of the log read. */
  private headless = false
  /** Something `game` depends on changed in this batch of lines. */
  private dirty = false
  private objects = new Map<number, Obj>()
  /** Zone id → its type, owner and the instances in it. */
  private zones = new Map<number, { type: string; owner?: number; ids: number[] }>()
  private readonly faceOf?: MatchLogOptions['faceOf']

  constructor(opts: MatchLogOptions = {}) {
    this.faceOf = opts.faceOf
  }

  get game(): MatchGameState | null {
    return this.current
  }
  get scene(): string | null {
    return this.lastScene
  }
  /**
   * A game is under way but its start (Arena's ConnectResp with the deck list,
   * or the first state that numbers the game) was not in what was read, so it
   * can't be tracked. Reading further back may find it.
   */
  get missingStart(): boolean {
    if (this.gameNumber === 0) return this.headless
    return !this.isOver && (this.deck.size === 0 || this.seat == null)
  }

  /** Reads `lines`; returns whether `game` or `scene` changed. The game is worked out once, after the last line. */
  feed(lines: Iterable<string>): boolean {
    const before = this.current
    let changed = false
    for (const line of lines) {
      try {
        const sc = line.indexOf(SCENE)
        if (sc >= 0) {
          const to = decode(line.slice(sc + SCENE.length))?.toSceneName
          if (typeof to === 'string' && to !== this.lastScene) {
            this.lastScene = to
            changed = true
          }
          continue
        }
        for (const block of this.scanner.feed(line)) {
          const j = decode(block)
          if (j) this.apply(j, block.includes('submitDeckResp'))
        }
      } catch {
        /* skip the line */
      }
    }
    if (this.dirty) {
      this.dirty = false
      this.current = this.snapshot()
    }
    return differs(before, this.current) || changed
  }

  private apply(j: Json, submit: boolean) {
    const room = j.matchGameRoomStateChangedEvent
    if (isMap(room)) this.room(room)
    const gre = j.greToClientEvent
    if (isMap(gre)) {
      for (const m of arr(gre.greToClientMessages)) if (isMap(m)) this.gre(m)
    }
    // Sideboarding (best-of-three): the deck the client submits for the next
    // game, wherever its message nests it (the payload is sometimes a JSON string).
    if (submit && !isMap(room) && !isMap(gre)) this.submitted(j, 0)
  }

  private submitted(v: unknown, depth: number) {
    if (depth > 4) return
    if (typeof v === 'string') v = v.includes('submitDeckResp') ? decode(v) : null
    if (!isMap(v)) return
    const resp = v.submitDeckResp
    const cards = isMap(resp) && isMap(resp.deck) ? count(resp.deck.deckCards) : null
    if (cards?.size) {
      this.submit(cards)
      return
    }
    for (const x of Object.values(v)) if (isMap(x) || typeof x === 'string') this.submitted(x, depth + 1)
  }

  /**
   * A deck list from the log. After a finished game it is the next game's (or
   * the next match's): it takes effect when that starts, so the finished game
   * keeps the list it was played with. Otherwise it is the list now (before
   * the first game, or when the next game began with no game-over state first).
   */
  private submit(cards: Map<number, number>) {
    if (this.gameNumber > 0 && this.isOver) {
      this.nextDeck = cards
      return
    }
    this.deck = cards
    this.nextDeck = null
    if (this.gameNumber > 0) this.dirty = true
  }

  private room(room: Json) {
    const info = room.gameRoomInfo
    if (!isMap(info)) return
    const config = info.gameRoomConfig
    if (isMap(config)) {
      const id = config.matchId
      if (typeof id === 'string' && id !== this.matchId) {
        this.matchId = id
        this.gameNumber = 0
        this.isOver = false
        this.headless = false
        // (Arena's ConnectResp, which carries the deck, can come before the room names the match.)
        if (this.nextDeck) this.deck = this.nextDeck
        this.nextDeck = null
        this.current = null
        this.dirty = false
        this.events.clear()
      }
      // Each seat's event (ours is known once ConnectResp names our seat).
      for (const p of arr(config.reservedPlayers)) {
        if (!isMap(p)) continue
        const seat = int(p.systemSeatId)
        if (seat != null && typeof p.eventId === 'string') {
          this.events.set(seat, p.eventId)
          if (this.gameNumber > 0) this.dirty = true
        }
      }
    }
    if (info.stateType === 'MatchGameRoomStateType_MatchCompleted' && this.gameNumber > 0 && !this.isOver) {
      this.isOver = true
      this.dirty = true
    }
  }

  private gre(m: Json) {
    const type = m.type
    if (type === 'GREMessageType_ConnectResp') {
      const seat = int(arr(m.systemSeatIds)[0])
      if (seat != null) this.seat = seat
      const resp = m.connectResp
      const cards = isMap(resp) && isMap(resp.deckMessage) ? count(resp.deckMessage.deckCards) : null
      if (cards?.size) this.submit(cards)
      return
    }
    if (type === 'GREMessageType_SubmitDeckReq') {
      // Arena asks for the next game's deck with the list it has; the client's answer replaces it.
      const req = m.submitDeckReq
      const cards = isMap(req) && isMap(req.deck) ? count(req.deck.deckCards) : null
      if (cards?.size) this.submit(cards)
      return
    }
    if (type !== 'GREMessageType_GameStateMessage' && type !== 'GREMessageType_QueuedGameStateMessage') return
    const gs = m.gameStateMessage
    if (!isMap(gs)) return
    // A message sent to one seat is ours (the seat is also in ConnectResp, which may be out of reach).
    const seats = arr(m.systemSeatIds)
    if (seats.length === 1 && int(seats[0]) != null) this.seat = int(seats[0])
    const info = isMap(gs.gameInfo) ? gs.gameInfo : null
    const n = info ? int(info.gameNumber) : undefined
    // A new game (game 2 or 3 too): start counting again, on the list submitted for it.
    if (n != null && n !== this.gameNumber) {
      this.gameNumber = n
      this.isOver = false
      this.objects.clear()
      this.zones.clear()
      if (this.nextDeck) this.deck = this.nextDeck
      this.nextDeck = null
      if (info && typeof info.matchID === 'string' && info.matchID) this.matchId = info.matchID
    }
    if (this.gameNumber === 0) {
      this.headless = true
      return
    }
    if (gs.type === 'GameStateType_Full') {
      this.objects.clear()
      this.zones.clear()
    }
    for (const d of arr(gs.diffDeletedInstanceIds)) {
      const id = int(d)
      if (id != null) this.objects.delete(id)
    }
    for (const o of arr(gs.gameObjects)) {
      if (!isMap(o)) continue
      const id = int(o.instanceId)
      const grp = int(o.grpId)
      const owner = int(o.ownerSeatId)
      if (id == null || grp == null || owner == null) continue
      const overlay = int(o.overlayGrpId)
      // A copy (of a spell on the stack, say) never was in the library.
      this.objects.set(id, { grp, overlay: overlay || undefined, owner, card: o.type === 'GameObjectType_Card' && o.isCopy !== true })
    }
    for (const z of arr(gs.zones)) {
      if (!isMap(z)) continue
      const id = int(z.zoneId)
      if (id == null) continue
      this.zones.set(id, { type: String(z.type), owner: int(z.ownerSeatId), ids: arr(z.objectInstanceIds).map(int).filter((x): x is number => x != null) })
    }
    // Once over, a game stays over (Arena keeps sending states for it) until the next one starts.
    if (info && (info.stage === 'GameStage_GameOver' || info.matchState === 'MatchState_GameComplete')) this.isOver = true
    this.dirty = true
  }

  /** The deck's id for a card seen in play: its own, the printed card's (another face is showing), or the card list's answer. */
  private deckId(o: Obj): number {
    if (this.deck.has(o.grp)) return o.grp
    if (o.overlay != null && this.deck.has(o.overlay)) return o.overlay
    return this.faceOf?.(o.grp, this.deck) ?? o.grp
  }

  private snapshot(): MatchGameState {
    const seat = this.seat
    let library: number | null = null
    const seen = new Map<number, number>()
    if (seat != null) {
      for (const z of this.zones.values()) {
        if (z.type === 'ZoneType_Library') {
          if (z.owner === seat) library = (library ?? 0) + z.ids.length
          continue
        }
        if (!OUTSIDE.has(z.type)) continue
        for (const id of z.ids) {
          const o = this.objects.get(id)
          // The player's own cards (not tokens, not copies, not the opponent's).
          if (!o || o.owner !== seat || !o.card) continue
          const card = this.deckId(o)
          seen.set(card, (seen.get(card) ?? 0) + 1)
        }
      }
    }
    const remaining = new Map<number, number>()
    for (const [id, n] of this.deck) {
      const left = n - (seen.get(id) ?? 0)
      if (left > 0) remaining.set(id, left)
    }
    const firstEvent = this.events.values().next()
    const counted = sum(remaining)
    return {
      matchId: this.matchId,
      eventId: (seat != null ? this.events.get(seat) : undefined) ?? (firstEvent.done ? '' : firstEvent.value),
      gameNumber: this.gameNumber,
      deck: this.deck,
      remaining,
      libraryCount: library,
      deckSize: sum(this.deck),
      left: library ?? counted,
      unaccounted: library == null || this.deck.size === 0 ? 0 : counted - library,
      over: this.isOver,
    }
  }
}
