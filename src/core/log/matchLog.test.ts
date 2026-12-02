// The deck tracker's reader (matchLog.ts, a port of the live app's match_log.dart and its test):
// the player's deck from Arena's ConnectResp, cards left from the library zone, which cards (the
// deck less the player's own cards seen outside the library; tokens and the opponent's cards
// never count), a reset every game (Bo3 games 2 and 3), the sideboarded list, and Arena's screen.
import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { MatchLogReader } from './matchLog'
import { T, completed, connect, gre, gsm, playing } from './fixtures/logBuilders'

const EVENT = 'PremierDraft_DSK_20240924'
const zone = (zoneId: number, type: string, ownerSeatId: number | null, ids: number[]) => ({ zoneId, type: `ZoneType_${type}`, ...(ownerSeatId == null ? {} : { ownerSeatId }), objectInstanceIds: ids })
const obj = (instanceId: number, grpId: number, ownerSeatId: number, token = false) => ({ instanceId, grpId, ownerSeatId, type: token ? 'GameObjectType_Token' : 'GameObjectType_Card' })
interface Body {
  full?: boolean
  zones?: object[]
  objects?: object[]
  deleted?: number[]
  info?: object
}
const state = (game: number, b: Body = {}) =>
  gsm('m1', game, false, { ...(b.full ? { type: 'GameStateType_Full' } : { type: 'GameStateType_Diff' }), zones: b.zones ?? [], gameObjects: b.objects ?? [], diffDeletedInstanceIds: b.deleted ?? [] }, b.info)
const scene = (to: string, from = 'X') => `[UnityCrossThreadLogger]Client.SceneChange ${JSON.stringify({ fromSceneName: from, toSceneName: to })}`
/** Lines as the live reader gets them (a builder's entry is a time line plus a JSON line). */
const lines = (...parts: string[]) => parts.flatMap((p) => p.split('\n'))
const feed = (r: MatchLogReader, ...parts: string[]) => r.feed(lines(...parts))

// 2× card 100, 1× card 200, 2× land 300.
const DECK = [100, 100, 200, 300, 300]

describe('MatchLogReader', () => {
  it('cards left and which: the deck less our cards out of the library; tokens and theirs never count', () => {
    const r = new MatchLogReader()
    feed(
      r,
      playing('m1', EVENT),
      connect(DECK),
      state(1, {
        full: true,
        zones: [zone(31, 'Hand', 1, [50]), zone(32, 'Library', 1, [1, 2, 3, 4]), zone(36, 'Library', 2, [70, 71, 72]), zone(28, 'Battlefield', null, [80, 81])],
        objects: [obj(50, 100, 1), obj(80, 999, 1, true), obj(81, 200, 2)],
      }),
    )
    const g = r.game!
    expect(g.eventId).toBe(EVENT)
    expect([g.gameNumber, g.deckSize, g.left]).toEqual([1, 5, 4])
    expect(g.remaining).toEqual(new Map([[100, 1], [200, 1], [300, 2]]))
    expect(g.over).toBe(false)

    // A diff: the 100 is cast (a new instance on the battlefield, the hand's old id deleted) and a land drawn.
    const changed = feed(
      r,
      state(1, {
        zones: [zone(31, 'Hand', 1, [51]), zone(32, 'Library', 1, [2, 3, 4]), zone(28, 'Battlefield', null, [80, 81, 52])],
        objects: [obj(51, 300, 1), obj(52, 100, 1)],
        deleted: [50],
      }),
    )
    expect(changed).toBe(true)
    expect(r.game!.left).toBe(3)
    expect(r.game!.remaining).toEqual(new Map([[100, 1], [200, 1], [300, 1]]))
  })

  it('our card under the opponent’s control still counts as ours (owner, not controller)', () => {
    const r = new MatchLogReader()
    feed(r, playing('m1', EVENT), connect(DECK), state(1, { full: true, zones: [zone(32, 'Library', 1, [1, 2, 3, 4]), zone(28, 'Battlefield', null, [60])], objects: [{ ...obj(60, 200, 1), controllerSeatId: 2 }] }))
    expect(r.game!.remaining.get(200)).toBeUndefined()
  })

  it('a mulligan puts the hand back: the library is whole again, then the new hand and the card sent to the bottom', () => {
    const r = new MatchLogReader()
    // The opening seven of a 5-card test deck is its first three cards.
    feed(r, playing('m1', EVENT), connect(DECK), state(1, { full: true, zones: [zone(31, 'Hand', 1, [50, 51, 52]), zone(32, 'Library', 1, [1, 2])], objects: [obj(50, 100, 1), obj(51, 100, 1), obj(52, 200, 1)] }))
    expect(r.game!.remaining).toEqual(new Map([[300, 2]]))
    // Mulligan: the hand goes back and the library is shuffled (every instance gets a new id).
    feed(r, state(1, { zones: [zone(31, 'Hand', 1, []), zone(32, 'Library', 1, [10, 11, 12, 13, 14])], deleted: [50, 51, 52] }))
    expect(r.game!.left).toBe(5)
    expect(r.game!.remaining).toEqual(new Map([[100, 2], [200, 1], [300, 2]]))
    // The new hand of three, then one of them to the bottom (London mulligan).
    feed(r, state(1, { zones: [zone(31, 'Hand', 1, [60, 61, 62]), zone(32, 'Library', 1, [13, 14])], objects: [obj(60, 300, 1), obj(61, 300, 1), obj(62, 100, 1)] }))
    expect(r.game!.remaining).toEqual(new Map([[100, 1], [200, 1]]))
    feed(r, state(1, { zones: [zone(31, 'Hand', 1, [60, 62]), zone(32, 'Library', 1, [13, 14, 63])], deleted: [61] }))
    expect(r.game!.left).toBe(3)
    expect(r.game!.remaining).toEqual(new Map([[100, 1], [200, 1], [300, 1]]))
  })

  it('scry changes nothing (the order is not tracked); surveil to the graveyard takes the card out; a shuffle keeps the counts', () => {
    const r = new MatchLogReader()
    feed(r, playing('m1', EVENT), connect(DECK), state(1, { full: true, zones: [zone(31, 'Hand', 1, [50]), zone(32, 'Library', 1, [1, 2, 3, 4]), zone(33, 'Graveyard', 1, [])], objects: [obj(50, 100, 1)] }))
    // Scry 1 to the bottom: the same cards in another order.
    expect(feed(r, state(1, { zones: [zone(32, 'Library', 1, [2, 3, 4, 1])] }))).toBe(false)
    expect(r.game!.remaining).toEqual(new Map([[100, 1], [200, 1], [300, 2]]))
    // Surveil 1 into the graveyard: the card is revealed there.
    expect(feed(r, state(1, { zones: [zone(32, 'Library', 1, [3, 4, 1]), zone(33, 'Graveyard', 1, [90])], objects: [obj(90, 200, 1)], deleted: [2] }))).toBe(true)
    expect(r.game!.left).toBe(3)
    expect(r.game!.remaining).toEqual(new Map([[100, 1], [300, 2]]))
    // A shuffle: new instance ids for the whole library, the same cards.
    expect(feed(r, state(1, { zones: [zone(32, 'Library', 1, [201, 202, 203])], deleted: [3, 4, 1] }))).toBe(false)
    expect(r.game!.remaining).toEqual(new Map([[100, 1], [300, 2]]))
  })

  it('a new game starts counting again; game 2 uses the list the client submitted after sideboarding', () => {
    const r = new MatchLogReader()
    feed(
      r,
      playing('m1', 'TradDraft_DSK_20240924'),
      connect(DECK),
      state(1, { full: true, zones: [zone(32, 'Library', 1, [1]), zone(31, 'Hand', 1, [50, 51, 52, 53])], objects: [obj(50, 100, 1), obj(51, 100, 1), obj(52, 200, 1), obj(53, 300, 1)] }),
      state(1, { info: { stage: 'GameStage_GameOver' } }),
    )
    expect(r.game!.over).toBe(true)
    expect(r.game!.left).toBe(1)
    // Between games Arena asks for the deck (the old list) and the client answers with the new one: the 200 out, a 400 in.
    const req = gre({ type: 'GREMessageType_SubmitDeckReq', systemSeatIds: [1], submitDeckReq: { deck: { deckCards: DECK, sideboardCards: [400] } } })
    const resp = `${T}: Me to Match: ClientToGremessage\n${JSON.stringify({ requestId: 9, clientToMatchServiceMessageType: 'ClientToMatchServiceMessageType_ClientToGREMessage', payload: { type: 'ClientMessageType_SubmitDeckResp', submitDeckResp: { deck: { deckCards: [100, 100, 400, 300, 300], sideboardCards: [200] } } } })}`
    feed(r, req, resp)
    // Until game 2 starts, the finished game keeps the list it was played with.
    expect(r.game!.gameNumber).toBe(1)
    expect(r.game!.deck).toEqual(new Map([[100, 2], [200, 1], [300, 2]]))
    expect(r.game!.remaining).toEqual(new Map([[300, 1]]))
    feed(r, state(2, { full: true, zones: [zone(32, 'Library', 1, [1, 2, 3, 4, 5])] }))
    const g = r.game!
    expect([g.gameNumber, g.over, g.left]).toEqual([2, false, 5])
    expect(g.remaining).toEqual(new Map([[100, 2], [400, 1], [300, 2]]))
  })

  it('game 3: the list submitted again (payload as a JSON string, as the client sometimes writes it)', () => {
    const r = new MatchLogReader()
    feed(r, playing('m1', 'TradDraft_DSK_20240924'), connect(DECK), state(1, { full: true, zones: [zone(32, 'Library', 1, [1, 2, 3, 4, 5])] }), state(1, { info: { stage: 'GameStage_GameOver' } }))
    const submit = (deckCards: number[]) => `${T}: Me to Match: ClientToGremessage\n${JSON.stringify({ clientToMatchServiceMessageType: 'ClientToMatchServiceMessageType_ClientToGREMessage', payload: JSON.stringify({ type: 'ClientMessageType_SubmitDeckResp', submitDeckResp: { deck: { deckCards } } }) })}`
    feed(r, submit([100, 100, 400, 300, 300]), state(2, { full: true, zones: [zone(32, 'Library', 1, [1, 2, 3, 4, 5])] }), state(2, { info: { stage: 'GameStage_GameOver' } }))
    feed(r, submit([100, 200, 400, 300, 300]), state(3, { full: true, zones: [zone(31, 'Hand', 1, [50]), zone(32, 'Library', 1, [1, 2, 3, 4])], objects: [obj(50, 400, 1)] }))
    const g = r.game!
    expect([g.gameNumber, g.over, g.left]).toEqual([3, false, 4])
    expect(g.deck).toEqual(new Map([[100, 1], [200, 1], [400, 1], [300, 2]]))
    expect(g.remaining).toEqual(new Map([[100, 1], [200, 1], [300, 2]]))
  })

  it('a list submitted just after the next game began (no game-over state in between) is that game’s list', () => {
    const r = new MatchLogReader()
    feed(r, playing('m1', 'TradDraft_DSK_20240924'), connect(DECK), state(1, { full: true, zones: [zone(32, 'Library', 1, [1, 2, 3, 4, 5])] }), state(1, { info: { stage: 'GameStage_GameOver' } }))
    feed(r, state(2, { full: true, zones: [zone(32, 'Library', 1, [1, 2, 3, 4, 5])] }))
    const resp = `${T}: Me to Match: ClientToGremessage\n${JSON.stringify({ payload: { type: 'ClientMessageType_SubmitDeckResp', submitDeckResp: { deck: { deckCards: [100, 100, 400, 300, 300] } } } })}`
    expect(feed(r, resp)).toBe(true)
    expect(r.game!.remaining).toEqual(new Map([[100, 2], [400, 1], [300, 2]]))
  })

  it('other faces and copies: a card under its other id counts once as the deck’s card; a copy on the stack is not a card of the deck', () => {
    const r = new MatchLogReader({ faceOf: (grp, deck) => (grp === 201 && deck.has(200) ? 200 : undefined) })
    feed(
      r,
      playing('m1', EVENT),
      connect(DECK),
      state(1, {
        full: true,
        zones: [zone(32, 'Library', 1, [1, 2]), zone(28, 'Battlefield', null, [60, 61]), zone(27, 'Stack', null, [62, 63])],
        objects: [
          // Arena shows the face in play under grpId and keeps the printed card in overlayGrpId.
          { ...obj(60, 101, 1), overlayGrpId: 100 },
          // A face the log names only by its own id: the card list says which card it belongs to.
          obj(61, 201, 1),
          // A spell and its copy: the copy never was in the library.
          obj(62, 100, 1),
          { ...obj(63, 100, 1), isCopy: true },
        ],
      }),
    )
    const g = r.game!
    expect(g.remaining).toEqual(new Map([[300, 2]]))
    expect(g.unaccounted).toBe(0)
  })

  it('a card of ours the list cannot place leaves the count one over Arena’s: the game says so', () => {
    const r = new MatchLogReader()
    feed(r, playing('m1', EVENT), connect(DECK), state(1, { full: true, zones: [zone(32, 'Library', 1, [1, 2, 3, 4]), zone(28, 'Battlefield', null, [60])], objects: [obj(60, 777, 1)] }))
    const g = r.game!
    expect([...g.remaining.values()].reduce((a, b) => a + b, 0)).toBe(5)
    expect(g.left).toBe(4)
    expect(g.unaccounted).toBe(1)
  })

  it('joined after the start: the seat comes from the game states, the list is unknown, and the reader says the start is missing', () => {
    const r = new MatchLogReader()
    // No room, no ConnectResp: only a diff without the game number, then one with it.
    feed(r, gre({ type: 'GREMessageType_GameStateMessage', systemSeatIds: [1], gameStateMessage: { type: 'GameStateType_Diff', zones: [zone(32, 'Library', 1, [1, 2, 3])] } }))
    expect(r.game).toBeNull()
    expect(r.missingStart).toBe(true)
    feed(r, state(1, { zones: [zone(32, 'Library', 1, [1, 2])] }))
    const g = r.game!
    expect([g.deck.size, g.libraryCount, g.left]).toEqual([0, 2, 2])
    expect(r.missingStart).toBe(true)
    // With the list (a game read from its start) nothing is missing.
    const whole = new MatchLogReader()
    feed(whole, playing('m1', EVENT), connect(DECK), state(1, { full: true, zones: [zone(32, 'Library', 1, [1, 2, 3, 4, 5])] }))
    expect(whole.missingStart).toBe(false)
  })

  it('the game ends on Arena’s game-over state, or when the room says the match is complete (a concession)', () => {
    const r = new MatchLogReader()
    feed(r, playing('m1', EVENT), connect(DECK), state(1, { full: true, zones: [zone(32, 'Library', 1, [1, 2, 3, 4, 5])] }))
    expect(r.game!.over).toBe(false)
    expect(feed(r, completed('m1', EVENT, []))).toBe(true)
    expect(r.game!.over).toBe(true)
    expect(r.game!.left).toBe(5)
  })

  it('a new match forgets the last game until its first state', () => {
    const r = new MatchLogReader()
    feed(r, playing('m1', EVENT), connect(DECK), state(1, { full: true, zones: [zone(32, 'Library', 1, [1, 2, 3, 4, 5])] }), completed('m1', EVENT, []))
    feed(r, playing('m2', EVENT))
    expect(r.game).toBeNull()
  })

  it('the screen Arena went to', () => {
    const r = new MatchLogReader()
    expect(r.feed([scene('Home', 'EventLanding')])).toBe(true)
    expect(r.scene).toBe('Home')
    expect(r.game).toBeNull()
    expect(r.feed([scene('Home')])).toBe(false)
  })

  it('odd shapes never throw', () => {
    const r = new MatchLogReader()
    expect(() => r.feed(['{"greToClientEvent":{"greToClientMessages":[null,7,{"type":"GREMessageType_GameStateMessage"},{"type":"GREMessageType_GameStateMessage","gameStateMessage":{"gameInfo":{"gameNumber":"x"},"zones":[null,{}],"gameObjects":[null,{}]}}]}}', '{"matchGameRoomStateChangedEvent":7}', 'Client.SceneChange {oops'])).not.toThrow()
    expect(r.game).toBeNull()
  })

  it('the GRE fixture: every game state’s cards left match Arena’s own library count', () => {
    const r = new MatchLogReader()
    let checked = 0
    const games = new Set<string>()
    for (const l of readFileSync('src/core/log/fixtures/player_gre.log', 'utf8').split(/\r?\n/)) {
      if (!r.feed([l])) continue
      const g = r.game
      if (!g || g.libraryCount == null || !g.deck.size) continue
      expect([...g.remaining.values()].reduce((a, b) => a + b, 0), `${g.matchId} G${g.gameNumber}`).toBe(g.libraryCount)
      games.add(`${g.matchId}#${g.gameNumber}`)
      checked++
    }
    expect(checked).toBeGreaterThan(10)
    expect(games.size).toBeGreaterThan(1)
  })
})
