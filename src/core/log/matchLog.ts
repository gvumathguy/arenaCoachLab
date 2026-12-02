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
  /** Card id → copies in the deck this game (after sideboarding). */
  deck: ReadonlyMap<number, number>
  /** Card id → copies still in the library (cards with none left are absent). */
  remaining: ReadonlyMap<number, number>
  /** Cards in the library now, from Arena's own count (null before the first game state says). */
  libraryCount: number | null
  deckSize: number
  /** Cards left: Arena's count when known, else the deck less those seen. */
  left: number
  /** The game ended (it stays on screen until the next one starts). */
  over: boolean
}

/** The player's own cards in these zones are known to be out of the library. */
const OUTSIDE = new Set(['ZoneType_Hand', 'ZoneType_Battlefield', 'ZoneType_Graveyard', 'ZoneType_Exile', 'ZoneType_Stack'])
const SCENE = 'Client.SceneChange '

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
  private isOver = false
  /** Instance id → the card, its owner, and whether it is a card (not a token or an ability). */
  private objects = new Map<number, { grp: number; owner: number; card: boolean }>()
  /** Zone id → its type, owner and the instances in it. */
  private zones = new Map<number, { type: string; owner?: number; ids: number[] }>()

  get game(): MatchGameState | null {
    return this.current
  }
  get scene(): string | null {
    return this.lastScene
  }

  /** Reads `lines`; returns whether `game` or `scene` changed. */
  feed(lines: Iterable<string>): boolean {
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
          if (j && this.apply(j, block.includes('submitDeckResp'))) changed = true
        }
      } catch {
        /* skip the line */
      }
    }
    return changed
  }

  private apply(j: Json, submit: boolean): boolean {
    let changed = false
    const room = j.matchGameRoomStateChangedEvent
    if (isMap(room)) changed = this.room(room) || changed
    const gre = j.greToClientEvent
    if (isMap(gre)) {
      for (const m of arr(gre.greToClientMessages)) if (isMap(m)) changed = this.gre(m) || changed
    }
    // Sideboarding (best-of-three): the deck the client submits for the next
    // game, wherever its message nests it (the payload is sometimes a JSON string).
    if (submit && !isMap(room) && !isMap(gre)) this.submitted(j, 0)
    return changed
  }

  private submitted(v: unknown, depth: number) {
    if (depth > 4) return
    if (typeof v === 'string') v = v.includes('submitDeckResp') ? decode(v) : null
    if (!isMap(v)) return
    const resp = v.submitDeckResp
    const cards = isMap(resp) && isMap(resp.deck) ? count(resp.deck.deckCards) : null
    if (cards?.size) {
      this.deck = cards
      return
    }
    for (const x of Object.values(v)) if (isMap(x) || typeof x === 'string') this.submitted(x, depth + 1)
  }

  private room(room: Json): boolean {
    const info = room.gameRoomInfo
    if (!isMap(info)) return false
    let changed = false
    const config = info.gameRoomConfig
    if (isMap(config)) {
      const id = config.matchId
      if (typeof id === 'string' && id !== this.matchId) {
        this.matchId = id
        this.gameNumber = 0
        this.isOver = false
        changed = this.current != null
        this.current = null
        // (The deck stays: Arena's ConnectResp, which carries it, can come before the room names the match.)
        this.events.clear()
      }
      // Each seat's event (ours is known once ConnectResp names our seat).
      for (const p of arr(config.reservedPlayers)) {
        if (!isMap(p)) continue
        const seat = int(p.systemSeatId)
        if (seat != null && typeof p.eventId === 'string') this.events.set(seat, p.eventId)
      }
    }
    if (info.stateType === 'MatchGameRoomStateType_MatchCompleted' && this.current && !this.current.over) {
      this.isOver = true
      this.current = this.snapshot()
      return true
    }
    return changed
  }

  private gre(m: Json): boolean {
    const type = m.type
    if (type === 'GREMessageType_ConnectResp') {
      const seat = int(arr(m.systemSeatIds)[0])
      if (seat != null) this.seat = seat
      const resp = m.connectResp
      const cards = isMap(resp) && isMap(resp.deckMessage) ? count(resp.deckMessage.deckCards) : null
      if (cards?.size) this.deck = cards
      return false
    }
    if (type === 'GREMessageType_SubmitDeckReq') {
      // Arena asks for the next game's deck with the list it has; the client's answer replaces it.
      const req = m.submitDeckReq
      const cards = isMap(req) && isMap(req.deck) ? count(req.deck.deckCards) : null
      if (cards?.size) this.deck = cards
      return false
    }
    if (type !== 'GREMessageType_GameStateMessage' && type !== 'GREMessageType_QueuedGameStateMessage') return false
    const gs = m.gameStateMessage
    if (!isMap(gs)) return false
    const info = isMap(gs.gameInfo) ? gs.gameInfo : null
    const n = info ? int(info.gameNumber) : undefined
    // A new game (game 2 or 3 too): start counting again.
    if (n != null && n !== this.gameNumber) {
      this.gameNumber = n
      this.isOver = false
      this.objects.clear()
      this.zones.clear()
      if (info && typeof info.matchID === 'string' && info.matchID) this.matchId = info.matchID
    }
    if (this.gameNumber === 0) return false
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
      this.objects.set(id, { grp, owner, card: o.type === 'GameObjectType_Card' })
    }
    for (const z of arr(gs.zones)) {
      if (!isMap(z)) continue
      const id = int(z.zoneId)
      if (id == null) continue
      this.zones.set(id, { type: String(z.type), owner: int(z.ownerSeatId), ids: arr(z.objectInstanceIds).map(int).filter((x): x is number => x != null) })
    }
    // Once over, a game stays over (Arena keeps sending states for it) until the next one starts.
    if (info && (info.stage === 'GameStage_GameOver' || info.matchState === 'MatchState_GameComplete')) this.isOver = true
    const before = this.current
    const next = this.snapshot()
    this.current = next
    return !before || before.gameNumber !== next.gameNumber || before.libraryCount !== next.libraryCount || before.over !== next.over || !same(before.remaining, next.remaining) || !same(before.deck, next.deck)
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
          // The player's own cards (not tokens, not the opponent's).
          if (!o || o.owner !== seat || !o.card) continue
          seen.set(o.grp, (seen.get(o.grp) ?? 0) + 1)
        }
      }
    }
    const remaining = new Map<number, number>()
    for (const [id, n] of this.deck) {
      const left = n - (seen.get(id) ?? 0)
      if (left > 0) remaining.set(id, left)
    }
    const firstEvent = this.events.values().next()
    return {
      matchId: this.matchId,
      eventId: (seat != null ? this.events.get(seat) : undefined) ?? (firstEvent.done ? '' : firstEvent.value),
      gameNumber: this.gameNumber,
      deck: this.deck,
      remaining,
      libraryCount: library,
      deckSize: sum(this.deck),
      left: library ?? sum(remaining),
      over: this.isOver,
    }
  }
}
