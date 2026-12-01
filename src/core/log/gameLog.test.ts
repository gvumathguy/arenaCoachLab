import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { parseLog } from './mtgaLogParser'

const fixture = (n: string) => readFileSync(join(__dirname, 'fixtures', n), 'utf8')

/** The live app's expected games for player_gre.log (from the original Python tracker). */
type PyGame = Record<string, unknown> & { match_id: string; game_number: number }
const expected = JSON.parse(fixture('py_games.json')) as PyGame[]

describe('game reader (parity with the live app on player_gre.log)', () => {
  const games = parseLog(fixture('player_gre.log')).games ?? []
  it('finds every game', () => {
    expect(games.map((g) => `${g.matchId}#${g.gameNumber}`).sort()).toEqual(expected.map((g) => `${g.match_id}#${g.game_number}`).sort())
  })
  for (const py of expected) {
    it(`matches ${py.match_id.slice(-3)} game ${py.game_number}`, () => {
      const g = games.find((x) => x.matchId === py.match_id && x.gameNumber === py.game_number)!
      expect({
        won: g.won, onPlay: g.onPlay, turns: g.turns, myTurns: g.myTurns, mulligans: g.mulligans, openingHand: [...g.openingHand].sort(),
        openingLands: g.openingLands, lands: g.landDrops.length, cast: g.cast, oppCast: g.oppCast, drawn: g.drawn.map(([, c]) => c), life: g.life, endReason: g.endReason,
      }).toEqual({
        won: py.won, onPlay: py.on_play, turns: py.turns, myTurns: py.my_turns, mulligans: py.mulligans, openingHand: [...(py.opening_hand as number[])].sort(),
        openingLands: py.opening_lands, lands: py.lands_played, cast: py.cast, oppCast: py.opp_cast, drawn: py.drawn, life: [py.my_life, py.opp_life], endReason: py.end_reason,
      })
    })
  }
  it('replays each turn with only what the player could see', () => {
    const g = games[0]
    const t = g.replay.turns
    expect(t.length).toBe(g.turns)
    expect(t[0].mine).toBe(g.onPlay)
    // Your hand is known card by card; theirs is a count.
    expect(t.every((x) => Array.isArray(x.hand) && typeof x.oppHand === 'number')).toBe(true)
    // Every land you played is on your battlefield by the end of that turn.
    for (const [turn, grp] of g.landDrops) expect(t.find((x) => x.turn === turn)!.battlefield[0].some((c) => c.grpId === grp && c.land)).toBe(true)
    // Events: casts in the replay match the summary.
    const casts = t.flatMap((x) => x.events.flatMap((e) => (e.kind === "cast" && e.who === "me" ? [[x.turn, e.grpId]] : [])))
    expect(casts).toEqual(g.cast)
  })
})

it('Arena repeating the game-over state (game complete, then match complete) does not make an empty second game', () => {
  const lines = fixture('player_gre.log').split('\n')
  const i = lines.findIndex((l) => l.includes('GameStage_GameOver') && l.includes('"gameNumber": 1'))
  // The match-complete copy: the same game-over state again, as real logs send it.
  const again = lines[i].replace('"stage": "GameStage_GameOver"', '"stage": "GameStage_GameOver", "matchState": "MatchState_MatchComplete"').replace(/"turnInfo": \{[^}]*\}/, '"turnInfo": {"decisionPlayer": 1}')
  const log = [...lines.slice(0, i + 1), lines[i - 1].startsWith('[') ? lines[i - 1] : '[UnityCrossThreadLogger]', again, ...lines.slice(i + 1)].join('\n')
  const id = /"matchID": "([^"]+)"/.exec(lines[i])![1]
  const games = (parseLog(log).games ?? []).filter((g) => g.gameNumber === 1 && g.matchId === id)
  expect(games).toHaveLength(1)
  expect(games[0].turns).toBe(12)
  expect(games[0].replay.turns.length).toBe(12)
})

describe('combat', () => {
  // Hand-built GRE messages in Arena's shape: attack and block states on game objects, and the attack prompt.
  const gsm = (o: object) => `[UnityCrossThreadLogger]1/1/2026 1:00:00 PM\n${JSON.stringify({ greToClientEvent: { greToClientMessages: [{ type: 'GREMessageType_GameStateMessage', systemSeatIds: [1], gameStateMessage: { gameInfo: { matchID: 'm-combat', gameNumber: 1 }, ...o } }] } })}`
  const msg = (m: object) => `[UnityCrossThreadLogger]1/1/2026 1:00:00 PM\n${JSON.stringify({ greToClientEvent: { greToClientMessages: [{ systemSeatIds: [1], ...m }] } })}`
  const card = (instanceId: number, grpId: number, seat: number, extra: object = {}) => ({ type: 'GameObjectType_Card', instanceId, grpId, ownerSeatId: seat, controllerSeatId: seat, cardTypes: ['CardType_Creature'], visibility: 'Visibility_Public', ...extra })
  const log = [
    gsm({ turnInfo: { turnNumber: 1, activePlayer: 1, phase: 'Phase_Main1' }, gameObjects: [card(10, 500, 1), card(20, 600, 2)], zones: [{ zoneId: 1, type: 'ZoneType_Battlefield', objectInstanceIds: [10, 20] }] }),
    msg({ type: 'GREMessageType_DeclareAttackersReq', declareAttackersReq: { qualifiedAttackers: [{ attackerInstanceId: 10 }] } }),
    gsm({ turnInfo: { turnNumber: 1, activePlayer: 1, phase: 'Phase_Combat', step: 'Step_DeclareAttack' }, gameObjects: [card(10, 500, 1, { attackState: 'AttackState_Attacking', attackInfo: { targetId: 2 } })] }),
    gsm({ turnInfo: { turnNumber: 1, activePlayer: 1, phase: 'Phase_Combat', step: 'Step_DeclareBlock' }, gameObjects: [card(20, 600, 2, { blockState: 'BlockState_Blocking', blockInfo: { attackerIds: [10] } }), card(10, 500, 1, { attackState: 'AttackState_Attacking', blockState: 'BlockState_Blocked' })] }),
    gsm({ turnInfo: { turnNumber: 2, activePlayer: 2, phase: 'Phase_Main1' } }),
  ].join('\n')
  it('records attackers, blockers and the creatures Arena offered as attackers', () => {
    const g = (parseLog(log).games ?? []).find((x) => x.matchId === 'm-combat')!
    expect(g.replay.turns[0].combat).toEqual({ attackers: [{ grpId: 500, side: 'me' }], blocks: [{ grpId: 600, side: 'opp', blocking: [500] }], couldAttack: [500] })
    expect(g.replay.turns[1].combat).toBeUndefined()
  })
})

describe('offers and the pre-game', () => {
  const gsm = (o: object) => `[UnityCrossThreadLogger]1/1/2026 1:00:00 PM\n${JSON.stringify({ greToClientEvent: { greToClientMessages: [{ type: 'GREMessageType_GameStateMessage', systemSeatIds: [1], gameStateMessage: { gameInfo: { matchID: 'm-offer', gameNumber: 1 }, ...o } }] } })}`
  const offer = (ids: number[]) => `[UnityCrossThreadLogger]1/1/2026 1:00:00 PM\n${JSON.stringify({ greToClientEvent: { greToClientMessages: [{ type: 'GREMessageType_ActionsAvailableReq', systemSeatIds: [1], actionsAvailableReq: { actions: ids.map((id, i) => ({ actionType: 'ActionType_Cast', grpId: id, instanceId: 100 + i })) } }] } })}`
  const card = (instanceId: number, grpId: number, extra: object = {}) => ({ type: 'GameObjectType_Card', instanceId, grpId, ownerSeatId: 1, controllerSeatId: 1, cardTypes: ['CardType_Enchantment'], visibility: 'Visibility_Public', ...extra })
  const zt = (id: number, affected: number, category: string) => ({ id, type: ['AnnotationType_ZoneTransfer'], affectedIds: [affected], details: [{ key: 'category', valueString: [category] }] })
  it('a spell cast after Arena’s last offer is not "left castable", and nothing before turn 1 makes a row', () => {
    const log = [
      // Opening hand drawn before turn 1.
      gsm({ turnInfo: { activePlayer: 1 }, gameObjects: [card(100, 900), card(101, 901)], annotations: [zt(1, 100, 'Draw')] }),
      gsm({ turnInfo: { turnNumber: 1, activePlayer: 1, phase: 'Phase_Main1' } }),
      offer([900, 901]),
      // Cast 900 (Sheltered by Ghosts, say); Arena sends no new offer afterwards.
      gsm({ turnInfo: { turnNumber: 1, activePlayer: 1, phase: 'Phase_Main1' }, annotations: [zt(2, 100, 'CastSpell')] }),
      gsm({ turnInfo: { turnNumber: 2, activePlayer: 2, phase: 'Phase_Main1' } }),
    ].join('\n')
    const g = (parseLog(log).games ?? []).find((x) => x.matchId === 'm-offer')!
    expect(g.replay.turns.map((t) => t.turn)).toEqual([1, 2])
    expect(g.replay.turns[0].offered?.castable).toEqual([])
    expect(g.replay.turns[0].events).toEqual([{ who: 'me', kind: 'cast', grpId: 900 }])
  })
})
