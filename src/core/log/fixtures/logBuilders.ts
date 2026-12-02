/**
 * Small Player.logs in Arena's shape for tests: room state events with
 * finalMatchResult/resultList, GRE game state messages and EventSetDeckV2, to run
 * through the real parser (parseLog) and importer (importParsed). Test-only.
 */
import { InMemoryCardService } from '../../services/cardService'
import { parseLog } from '../mtgaLogParser'
import { importParsed } from '../toLab'

// ---------- log builders ----------

export const T = '[UnityCrossThreadLogger]1/1/2026 1:00:00 PM'
let stamp = T
/**
 * The time on the lines built from here on (games take their time from it; the parser reads it
 * as local time, so a round trip is exact in any time zone). `null`: back to the default.
 */
export function logTime(d: Date | null) {
  const two = (n: number) => String(n).padStart(2, '0')
  stamp = d ? `[UnityCrossThreadLogger]${d.getMonth() + 1}/${d.getDate()}/${d.getFullYear()} ${d.getHours() % 12 || 12}:${two(d.getMinutes())}:${two(d.getSeconds())} ${d.getHours() < 12 ? 'AM' : 'PM'}` : T
}
export const line = (o: object) => `${stamp}\n${JSON.stringify(o)}`
export const auth = line({ authenticateResponse: { clientId: 'ME', screenName: 'Me' } })

export const LAND = 1001
export const SPELL = 2001
export const SIDE = 3001
export const MAIN_60: [number, number][] = [[LAND, 24], [SPELL, 36]]
export const expand = (list: [number, number][]) => list.flatMap(([id, n]) => Array<number>(n).fill(id))

/** `==> EventSetDeckV2`: the deck chosen for an event (Summary + Deck in the request string). */
export function setDeck(eventName: string, deckId: string, format: string, main: [number, number][] = MAIN_60, extra: object = {}) {
  const request = {
    EventName: eventName,
    Summary: { Name: `Deck ${deckId}`, DeckId: deckId, Attributes: [{ name: 'Format', value: format }] },
    Deck: { MainDeck: main.map(([cardId, quantity]) => ({ cardId, quantity })), Sideboard: [{ cardId: SIDE, quantity: 3 }], ...extra },
  }
  return `[UnityCrossThreadLogger]==> EventSetDeckV2 ${JSON.stringify({ id: 'x', request: JSON.stringify(request) })}`
}

export const players = (eventId: string) => [
  { userId: 'ME', playerName: 'Me', systemSeatId: 1, teamId: 1, eventId },
  { userId: 'OPP', playerName: 'Rival', systemSeatId: 2, teamId: 2, eventId },
]
export const playing = (matchId: string, eventId: string, timestamp = '1793800000000') =>
  line({ timestamp, matchGameRoomStateChangedEvent: { gameRoomInfo: { stateType: 'MatchGameRoomStateType_Playing', gameRoomConfig: { matchId, reservedPlayers: players(eventId) } } } })

export type Res = Record<string, unknown>
export const gameRes = (winner: 1 | 2, reason = 'Game'): Res => ({ scope: 'MatchScope_Game', result: 'ResultType_WinLoss', winningTeamId: winner, reason: `ResultReason_${reason}` })
export const matchRes = (winner: 1 | 2, reason = 'Game'): Res => ({ scope: 'MatchScope_Match', result: 'ResultType_WinLoss', winningTeamId: winner, reason: `ResultReason_${reason}` })
/** A draw as the live app's own test log has it (player_full.log, match-0003-draw): winningTeamId 0. */
export const drawRes = (scope: 'Game' | 'Match'): Res => ({ scope: `MatchScope_${scope}`, result: 'ResultType_Draw', winningTeamId: 0, reason: 'ResultReason_Game' })
export const completed = (matchId: string, eventId: string, resultList: Res[], timestamp = '1793801000000') =>
  line({
    timestamp,
    matchGameRoomStateChangedEvent: {
      gameRoomInfo: { stateType: 'MatchGameRoomStateType_MatchCompleted', gameRoomConfig: { matchId, reservedPlayers: players(eventId) }, finalMatchResult: { matchId, matchCompletedReason: 'MatchCompletedReasonType_Success', resultList } },
    },
  })

export const gre = (...msgs: object[]) => line({ greToClientEvent: { greToClientMessages: msgs } })
export const connect = (deckCards: number[], sideboardCards?: number[]) => gre({ type: 'GREMessageType_ConnectResp', systemSeatIds: [1], connectResp: { deckMessage: { deckCards, ...(sideboardCards ? { sideboardCards } : {}) } } })
export const gsm = (matchID: string, gameNumber: number, bo3: boolean, body: Record<string, unknown>, gameInfo: object = {}) =>
  gre({
    type: 'GREMessageType_GameStateMessage',
    systemSeatIds: [1],
    gameStateMessage: { gameInfo: { matchID, gameNumber, stage: 'GameStage_Play', matchWinCondition: bo3 ? 'MatchWinCondition_Best2of3' : 'MatchWinCondition_SingleElimination', ...gameInfo }, ...body },
  })

export interface GameSpec {
  matchId: string
  gameNumber?: number
  bo3?: boolean
  /** Arena turns played (both players' turns count). 0 = ended before turn 1 (during mulligans). */
  turns?: number
  starter?: 1 | 2
  myMull?: number
  oppMull?: number
  /** Kept hand size (cards in hand at turn 1). */
  handSize?: number
  handLands?: number
  /** The kept hand, card by card (Arena card ids): instead of `handSize` and `handLands`. */
  hand?: number[]
  /** How the game-over state reads; null = no game-over state in the GRE stream (only the room result has it). */
  end?: { results: Res[] } | null
}

/** One game's GRE stream: pre-game (mulligans), turns, then the game-over state. */
export function game(s: GameSpec): string[] {
  const n = s.gameNumber ?? 1
  const bo3 = s.bo3 ?? false
  const starter = s.starter ?? 1
  const turns = s.turns ?? 6
  const handSize = s.handSize ?? 7 - (s.myMull ?? 0)
  const handLands = s.handLands ?? 3
  const ps = [
    { systemSeatNumber: 1, lifeTotal: 20, mulliganCount: s.myMull ?? 0 },
    { systemSeatNumber: 2, lifeTotal: 20, mulliganCount: s.oppMull ?? 0 },
  ]
  const ids = s.hand ?? Array.from({ length: handSize }, (_, i) => (i < handLands ? LAND : SPELL))
  const hand = ids.map((grpId, i) => ({ type: 'GameObjectType_Card', instanceId: 100 + i, grpId, ownerSeatId: 1, controllerSeatId: 1, cardTypes: [grpId === LAND ? 'CardType_Land' : 'CardType_Creature'], visibility: 'Visibility_Private' }))
  const zones = [{ zoneId: 31, type: 'ZoneType_Hand', ownerSeatId: 1, objectInstanceIds: hand.map((h) => h.instanceId) }]
  const out: string[] = []
  // Pre-game: mulligan decisions, no turn number yet.
  out.push(gsm(s.matchId, n, bo3, { turnInfo: { activePlayer: starter }, players: ps, gameObjects: hand, zones }))
  for (let t = 1; t <= turns; t++) {
    const active = t % 2 === 1 ? starter : starter === 1 ? 2 : 1
    out.push(gsm(s.matchId, n, bo3, { turnInfo: { turnNumber: t, activePlayer: active, phase: 'Phase_Beginning' }, players: ps, ...(t === 1 ? { gameObjects: hand, zones } : {}) }))
    out.push(gsm(s.matchId, n, bo3, { turnInfo: { turnNumber: t, activePlayer: active, phase: 'Phase_Main1' } }))
  }
  if (s.end) out.push(gsm(s.matchId, n, bo3, { turnInfo: turns ? { turnNumber: turns } : {}, players: ps }, { stage: 'GameStage_GameOver', results: s.end.results }))
  return out
}

export const cards = new InMemoryCardService([])
export const run = (...parts: (string | string[])[]) => {
  const parsed = parseLog(parts.flat().join('\n'))
  return { parsed, imported: importParsed(parsed, cards) }
}
export const end = (...results: Res[]) => ({ results })
