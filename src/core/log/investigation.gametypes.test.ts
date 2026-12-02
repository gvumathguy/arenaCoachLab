/**
 * Investigation: every game type the player will try in the real game (checklist item 3).
 * Bo1/Bo3 per format, sideboard swaps, Brawl, events, concessions, draws, timeouts, mulligans.
 *
 * Each case runs a small Player.log, built in Arena's shape (room state events with
 * finalMatchResult/resultList, GRE game state messages, EventSetDeckV2), through the real
 * parser (parseLog) and importer (importParsed).
 *
 * `it(...)`: the Lab already gets it right (regression coverage).
 * `it.fails(...)`: a confirmed problem; the comment says what Arena does and what the Lab does.
 * Notebook with root causes and fixes: docs/agents/investigator.md.
 */
import { describe, expect, it } from 'vitest'
import { InMemoryCardService } from '../services/cardService'
import { record } from '../stats'
import { classifyEvent } from './eventFormat'
import { parseLog } from './mtgaLogParser'
import { importParsed } from './toLab'

// ---------- log builders ----------

const T = '[UnityCrossThreadLogger]1/1/2026 1:00:00 PM'
const line = (o: object) => `${T}\n${JSON.stringify(o)}`
const auth = line({ authenticateResponse: { clientId: 'ME', screenName: 'Me' } })

const LAND = 1001
const SPELL = 2001
const SIDE = 3001
const MAIN_60: [number, number][] = [[LAND, 24], [SPELL, 36]]
const expand = (list: [number, number][]) => list.flatMap(([id, n]) => Array<number>(n).fill(id))

/** `==> EventSetDeckV2`: the deck chosen for an event (Summary + Deck in the request string). */
function setDeck(eventName: string, deckId: string, format: string, main: [number, number][] = MAIN_60, extra: object = {}) {
  const request = {
    EventName: eventName,
    Summary: { Name: `Deck ${deckId}`, DeckId: deckId, Attributes: [{ name: 'Format', value: format }] },
    Deck: { MainDeck: main.map(([cardId, quantity]) => ({ cardId, quantity })), Sideboard: [{ cardId: SIDE, quantity: 3 }], ...extra },
  }
  return `[UnityCrossThreadLogger]==> EventSetDeckV2 ${JSON.stringify({ id: 'x', request: JSON.stringify(request) })}`
}

const players = (eventId: string) => [
  { userId: 'ME', playerName: 'Me', systemSeatId: 1, teamId: 1, eventId },
  { userId: 'OPP', playerName: 'Rival', systemSeatId: 2, teamId: 2, eventId },
]
const playing = (matchId: string, eventId: string) =>
  line({ timestamp: '1793800000000', matchGameRoomStateChangedEvent: { gameRoomInfo: { stateType: 'MatchGameRoomStateType_Playing', gameRoomConfig: { matchId, reservedPlayers: players(eventId) } } } })

type Res = Record<string, unknown>
const gameRes = (winner: 1 | 2, reason = 'Game'): Res => ({ scope: 'MatchScope_Game', result: 'ResultType_WinLoss', winningTeamId: winner, reason: `ResultReason_${reason}` })
const matchRes = (winner: 1 | 2, reason = 'Game'): Res => ({ scope: 'MatchScope_Match', result: 'ResultType_WinLoss', winningTeamId: winner, reason: `ResultReason_${reason}` })
/** A draw as the live app's own test log has it (player_full.log, match-0003-draw): winningTeamId 0. */
const drawRes = (scope: 'Game' | 'Match'): Res => ({ scope: `MatchScope_${scope}`, result: 'ResultType_Draw', winningTeamId: 0, reason: 'ResultReason_Game' })
const completed = (matchId: string, eventId: string, resultList: Res[]) =>
  line({
    timestamp: '1793801000000',
    matchGameRoomStateChangedEvent: {
      gameRoomInfo: { stateType: 'MatchGameRoomStateType_MatchCompleted', gameRoomConfig: { matchId, reservedPlayers: players(eventId) }, finalMatchResult: { matchId, matchCompletedReason: 'MatchCompletedReasonType_Success', resultList } },
    },
  })

const gre = (...msgs: object[]) => line({ greToClientEvent: { greToClientMessages: msgs } })
const connect = (deckCards: number[]) => gre({ type: 'GREMessageType_ConnectResp', systemSeatIds: [1], connectResp: { deckMessage: { deckCards } } })
const gsm = (matchID: string, gameNumber: number, bo3: boolean, body: Record<string, unknown>, gameInfo: object = {}) =>
  gre({
    type: 'GREMessageType_GameStateMessage',
    systemSeatIds: [1],
    gameStateMessage: { gameInfo: { matchID, gameNumber, stage: 'GameStage_Play', matchWinCondition: bo3 ? 'MatchWinCondition_Best2of3' : 'MatchWinCondition_SingleElimination', ...gameInfo }, ...body },
  })

interface GameSpec {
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
  /** How the game-over state reads; null = no game-over state in the GRE stream (only the room result has it). */
  end?: { results: Res[] } | null
}

/** One game's GRE stream: pre-game (mulligans), turns, then the game-over state. */
function game(s: GameSpec): string[] {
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
  const hand = Array.from({ length: handSize }, (_, i) => ({ type: 'GameObjectType_Card', instanceId: 100 + i, grpId: i < handLands ? LAND : SPELL, ownerSeatId: 1, controllerSeatId: 1, cardTypes: [i < handLands ? 'CardType_Land' : 'CardType_Creature'], visibility: 'Visibility_Private' }))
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

const cards = new InMemoryCardService([])
const run = (...parts: (string | string[])[]) => {
  const parsed = parseLog(parts.flat().join('\n'))
  return { parsed, imported: importParsed(parsed, cards) }
}
const end = (...results: Res[]) => ({ results })

// ---------- formats and Bo ----------

describe('Bo1 and Bo3 per format', () => {
  const cases: [string, string, string, string, string][] = [
    // eventId, deck format, expected format, expected Bo, expected event name
    ['Ladder', 'Standard', 'Standard', 'Bo1', 'Ranked Standard'],
    ['Play', 'Standard', 'Standard', 'Bo1', 'Standard'],
    ['Traditional_Ladder', 'Standard', 'Standard', 'Bo3', 'Ranked Standard · Bo3'],
    ['Constructed_BestOf3', 'Standard', 'Standard', 'Bo3', 'Standard · Bo3'],
    ['Historic_Ladder', 'Historic', 'Historic', 'Bo1', 'Ranked Historic'],
    ['Historic_Play', 'Historic', 'Historic', 'Bo1', 'Historic'],
    ['Traditional_Historic_Ladder', 'Historic', 'Historic', 'Bo3', 'Ranked Historic · Bo3'],
    ['Explorer_Ladder', 'Explorer', 'Pioneer', 'Bo1', 'Ranked Pioneer'],
    ['Traditional_Explorer_Ladder', 'Explorer', 'Pioneer', 'Bo3', 'Ranked Pioneer · Bo3'],
    ['Pioneer_Ladder', 'Pioneer', 'Pioneer', 'Bo1', 'Ranked Pioneer'],
    ['QuickDraft_DSK_20241001', 'Limited', 'Limited', 'Bo1', 'Quick Draft · DSK'],
    ['PremierDraft_DSK_20240924', 'Limited', 'Limited', 'Bo1', 'Premier Draft · DSK'],
    ['TradDraft_DSK_20240924', 'Limited', 'Limited', 'Bo3', 'Traditional Draft · DSK'],
    ['Sealed_DSK_20240924', 'Limited', 'Limited', 'Bo1', 'Sealed · DSK'],
    ['TradSealed_DSK_20240924', 'Limited', 'Limited', 'Bo3', 'Traditional Sealed · DSK'],
    ['Play_Brawl', 'StandardBrawl', 'Brawl', 'Bo1', 'Brawl'],
    ['Play_Brawl_Historic', 'HistoricBrawl', 'Brawl', 'Bo1', 'Brawl'],
  ]
  for (const [eventId, deckFormat, format, bo, name] of cases) {
    it(`${eventId}: ${format} ${bo}, "${name}"`, () => {
      const bo3 = bo === 'Bo3'
      const results = bo3 ? [gameRes(1), gameRes(1), matchRes(1)] : [gameRes(1), matchRes(1)]
      const { imported } = run(
        auth,
        setDeck(eventId, 'd1', deckFormat),
        playing('m1', eventId),
        connect(expand(MAIN_60)),
        game({ matchId: 'm1', bo3, end: end(gameRes(1)) }),
        ...(bo3 ? [game({ matchId: 'm1', gameNumber: 2, bo3, starter: 2, end: end(gameRes(1)) })] : []),
        completed('m1', eventId, results),
      )
      expect(imported.unassigned).toBe(0)
      expect(imported.matches).toHaveLength(bo3 ? 2 : 1)
      for (const m of imported.matches) expect({ deckId: m.deckId, format: m.format, bo: m.bo, eventName: m.eventName }).toEqual({ deckId: 'd1', format, bo, eventName: name })
      expect(record(imported.matches)).toEqual({ wins: 1, losses: 0 })
      if (format === 'Limited') expect(imported.decks.find((d) => d.id === 'd1')?.format).toBe('Limited')
    })
  }

  it('Bo3 2-1: one record per game, games 2 and 3 post-board, one match win, play/draw per game', () => {
    const { imported } = run(
      auth,
      setDeck('Traditional_Ladder', 'd1', 'Standard'),
      playing('m1', 'Traditional_Ladder'),
      connect(expand(MAIN_60)),
      game({ matchId: 'm1', bo3: true, starter: 1, end: end(gameRes(2)) }),
      game({ matchId: 'm1', gameNumber: 2, bo3: true, starter: 1, end: end(gameRes(1)) }),
      game({ matchId: 'm1', gameNumber: 3, bo3: true, starter: 2, end: end(gameRes(1)) }),
      completed('m1', 'Traditional_Ladder', [gameRes(2), gameRes(1), gameRes(1), matchRes(1)]),
    )
    const ms = imported.matches
    expect(ms.map((m) => [m.id, m.gameNo, !!m.postBoard, m.won, m.onPlay])).toEqual([
      ['m1', 1, false, false, true],
      ['m1-g2', 2, true, true, true],
      ['m1-g3', 3, true, true, false],
    ])
    expect(ms.every((m) => m.gameWins === 2 && m.gameLosses === 1 && m.matchId === 'm1')).toBe(true)
    expect(record(ms)).toEqual({ wins: 1, losses: 0 })
  })

  it('a match with no GRE detail (Detailed Logs cut) still records one result from the room', () => {
    const { imported } = run(auth, setDeck('Traditional_Ladder', 'd1', 'Standard'), playing('m1', 'Traditional_Ladder'), completed('m1', 'Traditional_Ladder', [gameRes(1), gameRes(2), gameRes(1), matchRes(1)]))
    expect(imported.matches).toHaveLength(1)
    expect(imported.matches[0]).toMatchObject({ won: true, bo: 'Bo3', gameWins: 2, gameLosses: 1, turns: 0 })
  })
})

// ---------- sideboarding ----------

describe('Bo3 sideboard swaps', () => {
  const g2Deck = [...expand(MAIN_60).slice(0, 59), SIDE] // one SPELL out, one SIDE in

  it('Arena connecting again with the new 60 for game 2 shows the swap', () => {
    const { imported } = run(
      auth,
      setDeck('Traditional_Ladder', 'd1', 'Standard'),
      playing('m1', 'Traditional_Ladder'),
      connect(expand(MAIN_60)),
      game({ matchId: 'm1', bo3: true, end: end(gameRes(2)) }),
      connect(g2Deck),
      game({ matchId: 'm1', gameNumber: 2, bo3: true, end: end(gameRes(1)) }),
      completed('m1', 'Traditional_Ladder', [gameRes(2), gameRes(1), gameRes(2), matchRes(2)]),
    )
    expect(imported.matches.find((m) => m.gameNo === 2)?.sideboard).toEqual({ in: [`Card #${SIDE}`], out: [`Card #${SPELL}`] })
  })

  // Arena: between games of a Bo3 the GRE asks for the deck (GREMessageType_SubmitDeckReq, carrying the
  // previous list) and the client answers with the 60 it chose (ClientMessageType_SubmitDeckResp, a
  // client-to-GRE message). ConnectResp is sent once per match connection, so it holds game 1's list.
  // Lab: only ConnectResp sets a game's deck (gameLog.ts:196-200, :228) and client-to-GRE messages are never
  // read, so game 2 inherits game 1's list and no sideboard swap is recorded.
  it.fails('the sideboard swap Arena logs as SubmitDeckResp between games is recorded', () => {
    const submitReq = gre({ type: 'GREMessageType_SubmitDeckReq', systemSeatIds: [1], submitDeckReq: { deck: { deckCards: expand(MAIN_60), sideboardCards: [SIDE, SIDE, SIDE] } } })
    const submitResp = `${T}: Me to Match: ClientToGremessage\n${JSON.stringify({
      requestId: 9,
      clientToMatchServiceMessageType: 'ClientToMatchServiceMessageType_ClientToGREMessage',
      payload: { type: 'ClientMessageType_SubmitDeckResp', submitDeckResp: { deck: { deckCards: g2Deck, sideboardCards: [SPELL, SIDE, SIDE] } } },
    })}`
    const { imported } = run(
      auth,
      setDeck('Traditional_Ladder', 'd1', 'Standard'),
      playing('m1', 'Traditional_Ladder'),
      connect(expand(MAIN_60)),
      game({ matchId: 'm1', bo3: true, end: end(gameRes(2)) }),
      submitReq,
      submitResp,
      game({ matchId: 'm1', gameNumber: 2, bo3: true, end: end(gameRes(1)) }),
      completed('m1', 'Traditional_Ladder', [gameRes(2), gameRes(1), gameRes(2), matchRes(2)]),
    )
    expect(imported.matches.find((m) => m.gameNo === 2)?.sideboard).toEqual({ in: [`Card #${SIDE}`], out: [`Card #${SPELL}`] })
  })
})

// ---------- Brawl ----------

describe('Brawl and Historic Brawl', () => {
  // Arena: a Brawl deck's commander is in the deck JSON's CommandZone ([{cardId, quantity: 1}]), apart
  // from the 99 (Historic Brawl) or 59 (Standard Brawl) in MainDeck.
  // Lab: applyCards (mtgaLogParser.ts:418-425) reads MainDeck and Sideboard only, so the commander is lost:
  // the deck page, its colors and its exports show no commander.
  it.fails('the commander is kept with the deck', () => {
    const { imported } = run(
      auth,
      setDeck('Play_Brawl_Historic', 'b1', 'HistoricBrawl', [[LAND, 40], [SPELL, 59]], { CommandZone: [{ cardId: 5000, quantity: 1 }] }),
      playing('m1', 'Play_Brawl_Historic'),
      game({ matchId: 'm1', end: end(gameRes(1)) }),
      completed('m1', 'Play_Brawl_Historic', [gameRes(1), matchRes(1)]),
    )
    const deck = imported.decks.find((d) => d.id === 'b1')!
    expect([...deck.cards, ...(deck.sideboard ?? [])].some((c) => c.grpId === 5000)).toBe(true)
  })

  // Arena: Brawl (both kinds) gives one free mulligan: after one mulligan you still keep 7.
  // Lab: keptCards = 7 - mulliganCount for every format (toLab.ts:208), so a free mulligan reads as a
  // keep of 6 and counts in the mulligan rate. (Assumes mulliganCount counts the free one; see notebook.)
  it.fails('a free Brawl mulligan still keeps seven', () => {
    const { imported } = run(
      auth,
      setDeck('Play_Brawl_Historic', 'b1', 'HistoricBrawl', [[LAND, 40], [SPELL, 59]]),
      playing('m1', 'Play_Brawl_Historic'),
      game({ matchId: 'm1', myMull: 1, handSize: 7, end: end(gameRes(1)) }),
      completed('m1', 'Play_Brawl_Historic', [gameRes(1), matchRes(1)]),
    )
    expect(imported.matches[0].keptCards).toBe(7)
  })
})

// ---------- events ----------

describe('events', () => {
  it('Midweek Magic: the deck’s format, Bo1, a readable name with no raw id', () => {
    const ev = classifyEvent('Midweek_Magic_Artisan_20250101', { deckFormat: 'Historic' })
    expect(ev).toMatchObject({ format: 'Historic', bo: 'Bo1', displayName: 'Midweek Magic Artisan' })
  })

  it('Direct Challenge Bo1 and Bo3 (2-0) take the deck’s format', () => {
    const one = run(auth, setDeck('DirectGame', 'd1', 'Historic'), playing('m1', 'DirectGame'), game({ matchId: 'm1', end: end(gameRes(1)) }), completed('m1', 'DirectGame', [gameRes(1), matchRes(1)]))
    expect(one.imported.matches[0]).toMatchObject({ format: 'Historic', bo: 'Bo1', eventName: 'Direct Challenge (Historic)' })
    const three = run(
      auth,
      setDeck('DirectGame', 'd1', 'Historic'),
      playing('m2', 'DirectGame'),
      game({ matchId: 'm2', bo3: true, end: end(gameRes(1)) }),
      game({ matchId: 'm2', gameNumber: 2, bo3: true, end: end(gameRes(1)) }),
      completed('m2', 'DirectGame', [gameRes(1), gameRes(1), matchRes(1)]),
    )
    expect(three.imported.matches.map((m) => m.bo)).toEqual(['Bo3', 'Bo3'])
  })

  // Arena: the GRE says the match is Bo3 in every game state (gameInfo.matchWinCondition =
  // MatchWinCondition_Best2of3). A Bo3 Direct Challenge (event id DirectGame, no Bo in it) that ends after
  // one game (the opponent leaves between games) is still a Bo3.
  // Lab: Bo comes from the event id or from wins+losses > 1 (eventFormat.ts:44, toLab.ts:107); the GRE's
  // matchWinCondition is never read, so this match is filed as Bo1.
  it.fails('a Bo3 Direct Challenge that ends after one game stays Bo3', () => {
    const { imported } = run(
      auth,
      setDeck('DirectGame', 'd1', 'Standard'),
      playing('m1', 'DirectGame'),
      game({ matchId: 'm1', bo3: true, end: end(gameRes(1)) }),
      completed('m1', 'DirectGame', [gameRes(1), matchRes(1, 'Concede')]),
    )
    expect(imported.matches[0].bo).toBe('Bo3')
  })
})

// ---------- concessions ----------

describe('conceding', () => {
  for (const [who, winner, won] of [['you concede', 2, false], ['they concede', 1, true]] as const) {
    it(`Bo1, ${who} mid-game: result, Concede, turns`, () => {
      const { imported } = run(auth, setDeck('Ladder', 'd1', 'Standard'), playing('m1', 'Ladder'), game({ matchId: 'm1', turns: 5, end: end(gameRes(winner, 'Concede')) }), completed('m1', 'Ladder', [gameRes(winner, 'Concede'), matchRes(winner, 'Concede')]))
      expect(imported.matches[0]).toMatchObject({ won, endReason: 'Concede', gameTurns: 5, turns: 3 })
      expect(record(imported.matches)).toEqual({ wins: won ? 1 : 0, losses: won ? 0 : 1 })
    })
  }

  it('a concession with no game-over state in the GRE takes its result from the room', () => {
    const { imported } = run(auth, setDeck('Ladder', 'd1', 'Standard'), playing('m1', 'Ladder'), game({ matchId: 'm1', turns: 4, end: null }), completed('m1', 'Ladder', [gameRes(1, 'Concede'), matchRes(1, 'Concede')]))
    expect(imported.matches).toHaveLength(1)
    expect(imported.matches[0]).toMatchObject({ won: true, endReason: 'Concede', gameTurns: 4 })
  })

  it('Bo3, you concede game 2, game 3 is played: three records, the match result right', () => {
    const { imported } = run(
      auth,
      setDeck('Traditional_Ladder', 'd1', 'Standard'),
      playing('m1', 'Traditional_Ladder'),
      game({ matchId: 'm1', bo3: true, end: end(gameRes(1)) }),
      game({ matchId: 'm1', gameNumber: 2, bo3: true, turns: 3, end: end(gameRes(2, 'Concede')) }),
      game({ matchId: 'm1', gameNumber: 3, bo3: true, end: end(gameRes(1)) }),
      completed('m1', 'Traditional_Ladder', [gameRes(1), gameRes(2, 'Concede'), gameRes(1), matchRes(1)]),
    )
    expect(imported.matches.map((m) => [m.gameNo, m.won, m.endReason])).toEqual([[1, true, 'Game'], [2, false, 'Concede'], [3, true, 'Game']])
    expect(record(imported.matches)).toEqual({ wins: 1, losses: 0 })
  })

  it('Bo1 conceded during mulligans with no game-over state: one record from the room, no hand detail', () => {
    const { imported } = run(auth, setDeck('Ladder', 'd1', 'Standard'), playing('m1', 'Ladder'), game({ matchId: 'm1', turns: 0, myMull: 1, end: null }), completed('m1', 'Ladder', [gameRes(2, 'Concede'), matchRes(2, 'Concede')]))
    expect(imported.matches).toHaveLength(1)
    expect(imported.matches[0]).toMatchObject({ won: false, turns: 0 })
    expect(imported.matches[0].keptCards).toBeUndefined()
  })

  // Arena: the game ended before anyone kept a hand; there is no opening hand.
  // Lab: the game-over state at turn 0 makes a full game record (gameLog.ts:331-340) and gameResult fills
  // keptCards = 7 - mulligans and landsInOpener = 0 (toLab.ts:208-209), so it counts as "kept seven with
  // 0 lands" in the hands and mulligan stats.
  it.fails('a game conceded during mulligans (game-over state at turn 0) has no kept hand', () => {
    const { imported } = run(auth, setDeck('Ladder', 'd1', 'Standard'), playing('m1', 'Ladder'), game({ matchId: 'm1', turns: 0, end: end(gameRes(2, 'Concede')) }), completed('m1', 'Ladder', [gameRes(2, 'Concede'), matchRes(2, 'Concede')]))
    expect(imported.matches[0]).toMatchObject({ won: false, endReason: 'Concede', turns: 0 })
    expect(imported.matches[0].keptCards).toBeUndefined()
  })

  // Arena: Bo3, you lose game 1, the opponent concedes game 2 during mulligans (no game-over state in the
  // GRE stream; the room's resultList has it), you win game 3: a 2-1 match win.
  // Lab: game 2 never reached turn 1, so GameLogReader drops it (gameLog.ts:189 and :225 keep only games
  // with turn > 0); importParsed makes records only for GRE games (toLab.ts:112-115), and the match result
  // is re-derived from those records (util.ts:20 matchWon: 1 win of 2 is not > half), so the match is a LOSS
  // and game 2 is missing.
  it.fails('Bo3: a game conceded during mulligans still counts, and the match is the win Arena says', () => {
    const { imported } = run(
      auth,
      setDeck('Traditional_Ladder', 'd1', 'Standard'),
      playing('m1', 'Traditional_Ladder'),
      game({ matchId: 'm1', bo3: true, end: end(gameRes(2)) }),
      game({ matchId: 'm1', gameNumber: 2, bo3: true, turns: 0, oppMull: 2, end: null }),
      game({ matchId: 'm1', gameNumber: 3, bo3: true, end: end(gameRes(1)) }),
      completed('m1', 'Traditional_Ladder', [gameRes(2), gameRes(1, 'Concede'), gameRes(1), matchRes(1)]),
    )
    expect(record(imported.matches)).toEqual({ wins: 1, losses: 0 })
    expect(imported.matches.map((m) => m.gameNo)).toEqual([1, 2, 3])
  })

  // Arena: you lose game 1 and the opponent leaves the match before game 2: you win the match (the
  // resultList's MatchScope_Match names you; there may be no second game result).
  // Lab: the one game record (a loss) decides the match (toLab.ts:116-123 ignores m.outcome; util.ts:20).
  it.fails('Bo3: the opponent leaving after game 1 is a match win', () => {
    const { imported } = run(
      auth,
      setDeck('Traditional_Ladder', 'd1', 'Standard'),
      playing('m1', 'Traditional_Ladder'),
      game({ matchId: 'm1', bo3: true, end: end(gameRes(2)) }),
      completed('m1', 'Traditional_Ladder', [gameRes(2), matchRes(1, 'Concede')]),
    )
    expect(record(imported.matches)).toEqual({ wins: 1, losses: 0 })
  })
})

// ---------- draws and timeouts ----------

describe('draws', () => {
  // Arena: a drawn game. The live app's own test log writes a draw as result ResultType_Draw with
  // winningTeamId 0 (player_full.log, match-0003-draw); the GRE game-over state carries the same result.
  // Lab: GameLogReader.build reads only winningTeamId (gameLog.ts:492, :505, :511): 0 is a number and not
  // the player's seat, so the game is a LOSS (won false, draw unset). buildMatch checks ResultType_Draw
  // (mtgaLogParser.ts:551) but the game record wins over it.
  it.fails('a drawn game (winningTeamId 0) is a draw, not a loss', () => {
    const { parsed, imported } = run(auth, setDeck('Ladder', 'd1', 'Standard'), playing('m1', 'Ladder'), game({ matchId: 'm1', end: end(drawRes('Game')) }), completed('m1', 'Ladder', [drawRes('Game'), drawRes('Match')]))
    expect(parsed.matches[0].outcome).toBe('draw')
    expect(imported.matches[0]).toMatchObject({ won: false, draw: true })
  })

  it('a drawn game with no winning team in the game-over state is a draw', () => {
    const noWinner = { scope: 'MatchScope_Game', result: 'ResultType_Draw', reason: 'ResultReason_Game' }
    const { imported } = run(auth, setDeck('Ladder', 'd1', 'Standard'), playing('m1', 'Ladder'), game({ matchId: 'm1', end: end(noWinner) }), completed('m1', 'Ladder', [drawRes('Game'), drawRes('Match')]))
    expect(imported.matches[0]).toMatchObject({ won: false, draw: true })
  })

  // Arena: a drawn match is neither a win nor a loss (ranked: no rank change).
  // Lab: record() counts every match that isn't won as a loss (stats.ts:9-11, losses = matches - wins),
  // so even a record marked draw: true shows as a loss on the dashboard and deck records.
  it.fails('a drawn match is not counted as a loss', () => {
    const { imported } = run(auth, setDeck('Ladder', 'd1', 'Standard'), playing('m1', 'Ladder'), completed('m1', 'Ladder', [drawRes('Game'), drawRes('Match')]))
    expect(imported.matches[0].draw).toBe(true)
    expect(record(imported.matches)).toEqual({ wins: 0, losses: 0 })
  })
})

describe('timeouts', () => {
  it('a game lost on time keeps the reason (Timeout)', () => {
    const { imported } = run(auth, setDeck('Ladder', 'd1', 'Standard'), playing('m1', 'Ladder'), game({ matchId: 'm1', end: end(gameRes(2, 'Timeout')) }), completed('m1', 'Ladder', [gameRes(2, 'Timeout'), matchRes(2, 'Timeout')]))
    expect(imported.matches[0]).toMatchObject({ won: false, endReason: 'Timeout' })
  })
})

// ---------- mulligans ----------

describe('mulligans', () => {
  it('you mulligan to six: keptCards 6, the six-card hand is the opening hand', () => {
    const { parsed, imported } = run(auth, setDeck('Ladder', 'd1', 'Standard'), playing('m1', 'Ladder'), game({ matchId: 'm1', myMull: 1, handLands: 2, end: end(gameRes(1)) }), completed('m1', 'Ladder', [gameRes(1), matchRes(1)]))
    expect(imported.matches[0]).toMatchObject({ keptCards: 6, landsInOpener: 2 })
    expect(parsed.games![0].openingHand).toHaveLength(6)
  })

  it('the opponent’s mulligans are kept on the replay', () => {
    const { parsed } = run(auth, setDeck('Ladder', 'd1', 'Standard'), playing('m1', 'Ladder'), game({ matchId: 'm1', oppMull: 2, end: end(gameRes(1)) }), completed('m1', 'Ladder', [gameRes(1), matchRes(1)]))
    expect(parsed.games![0].oppMulligans).toBe(2)
    expect(parsed.games![0].replay.oppMulligans).toBe(2)
  })

  // Arena: you can mulligan down to four cards or fewer (London mulligan, Arena allows up to 7 mulligans).
  // Lab: keptCards = max(5, 7 - mulligans) (toLab.ts:208, type 7 | 6 | 5 in models.ts:44), so a keep of 4
  // reads as 5.
  it.fails('a mulligan to four reads as four', () => {
    const { imported } = run(auth, setDeck('Ladder', 'd1', 'Standard'), playing('m1', 'Ladder'), game({ matchId: 'm1', myMull: 3, end: end(gameRes(2)) }), completed('m1', 'Ladder', [gameRes(2), matchRes(2)]))
    expect(imported.matches[0].keptCards).toBe(4)
  })
})
