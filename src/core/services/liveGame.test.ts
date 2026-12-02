// The live reader behind the deck tracker: follows Player.log as it grows (only the new part),
// across a mulligan, a draw, the game ending, a Bo3's next game and a fresh log.
import { describe, expect, it } from 'vitest'
import { completed, connect, gsm, playing } from '../log/fixtures/logBuilders'
import { LiveGame } from './liveGame'
import { InMemoryLogSource } from './logSource'

const EVENT = 'TradDraft_TST_20260901'
const zone = (zoneId: number, type: string, ownerSeatId: number, ids: number[]) => ({ zoneId, type: `ZoneType_${type}`, ownerSeatId, objectInstanceIds: ids })
const obj = (instanceId: number, grpId: number) => ({ instanceId, grpId, ownerSeatId: 1, type: 'GameObjectType_Card' })
const state = (game: number, zones: object[], objects: object[] = [], info: object = {}, full = false) => gsm('m1', game, true, { type: full ? 'GameStateType_Full' : 'GameStateType_Diff', zones, gameObjects: objects }, info)
const DECK = [100, 100, 200, 300, 300]
const start = [playing('m1', EVENT), connect(DECK), state(1, [zone(31, 'Hand', 1, [50]), zone(32, 'Library', 1, [1, 2, 3, 4])], [obj(50, 100)], {}, true)]
const text = (...parts: string[]) => parts.join('\n') + '\n'
const source = (...parts: string[]) => new InMemoryLogSource([{ name: 'Player.log', text: text(...parts) }])

describe('InMemoryLogSource.tail', () => {
  it('the first look gives what is there (reset), later looks only what was added, nothing new gives null', async () => {
    const logs = source('one', 'two')
    expect(await logs.tail('t')).toEqual({ text: 'one\ntwo\n', reset: true })
    expect(await logs.tail('t')).toBeNull()
    logs.append('three\n')
    expect(await logs.tail('t')).toEqual({ text: 'three\n', reset: false })
    // Another reader keeps its own place.
    expect(await logs.tail('other')).toEqual({ text: 'one\ntwo\nthree\n', reset: true })
  })
  it('a long log: the first look reads only the end, from the start of a line', async () => {
    const logs = source('aaaaaaaaaa', 'bbbbbbbbbb', 'cccc')
    expect(await logs.tail('t', { backlog: 8 })).toEqual({ text: 'cccc\n', reset: true })
  })
  it('a new file (Arena restarted) is read from its start, with reset', async () => {
    const logs = source('one', 'two')
    await logs.tail('t')
    logs.useFiles([{ name: 'Player.log', text: 'new\n' }])
    expect(await logs.tail('t')).toEqual({ text: 'new\n', reset: true })
  })
  it('far behind, it starts again from the end; `restart` reads again from further back', async () => {
    const logs = source('one')
    await logs.tail('t', { backlog: 16 })
    logs.append('aaaaaaaaaa\nbbbbbbbbbb\ncccc\n')
    expect(await logs.tail('t', { backlog: 16 })).toEqual({ text: 'cccc\n', reset: true })
    expect(await logs.tail('t', { backlog: 24, restart: true })).toEqual({ text: 'bbbbbbbbbb\ncccc\n', reset: true })
  })
  it('no log: null', async () => {
    expect(await new InMemoryLogSource().tail('t')).toBeNull()
  })
})

describe('LiveGame', () => {
  it('reads the game already in the log when it starts, then follows each draw', async () => {
    const logs = source(...start)
    const live = new LiveGame(logs)
    let notified = 0
    live.subscribe(() => notified++)
    await live.tick()
    expect(live.game()?.left).toBe(4)
    expect(live.game()?.eventId).toBe(EVENT)
    expect(notified).toBe(1)
    await live.tick()
    expect(notified).toBe(1) // nothing new: no re-render

    logs.append(text(state(1, [zone(31, 'Hand', 1, [50, 51]), zone(32, 'Library', 1, [2, 3, 4])], [obj(51, 300)])))
    await live.tick()
    expect(live.game()?.left).toBe(3)
    expect(live.game()?.remaining).toEqual(new Map([[100, 1], [200, 1], [300, 1]]))
    expect(notified).toBe(2)
  })

  it('a line cut between two looks is read once it is whole', async () => {
    const logs = source(...start)
    const live = new LiveGame(logs)
    await live.tick()
    const next = text(state(1, [zone(31, 'Hand', 1, [50, 51]), zone(32, 'Library', 1, [2, 3, 4])], [obj(51, 300)]))
    const cut = next.length - 40
    logs.append(next.slice(0, cut))
    await live.tick()
    expect(live.game()?.left).toBe(4)
    logs.append(next.slice(cut))
    await live.tick()
    expect(live.game()?.left).toBe(3)
  })

  it('the game ending, then game 2 with its own count, then Arena’s home screen', async () => {
    const logs = source(...start)
    const live = new LiveGame(logs)
    await live.tick()
    logs.append(text(state(1, [], [], { stage: 'GameStage_GameOver' })))
    await live.tick()
    expect(live.game()?.over).toBe(true)
    logs.append(text(state(2, [zone(31, 'Hand', 1, []), zone(32, 'Library', 1, [1, 2, 3, 4, 5])], [], {}, true)))
    await live.tick()
    expect([live.game()?.gameNumber, live.game()?.over, live.game()?.left]).toEqual([2, false, 5])
    logs.append(text(completed('m1', EVENT, []), '[UnityCrossThreadLogger]Client.SceneChange {"fromSceneName":"EventLanding","toSceneName":"Home"}'))
    await live.tick()
    expect(live.game()?.over).toBe(true)
    expect(live.scene()).toBe('Home')
  })

  it('a fresh log (Arena restarted) starts over: the old game is gone', async () => {
    const logs = source(...start)
    const live = new LiveGame(logs)
    await live.tick()
    expect(live.game()).not.toBeNull()
    logs.useFiles([{ name: 'Player.log', text: 'Arena starting\n' }])
    await live.tick()
    expect(live.game()).toBeNull()
  })

  // A long game: its start (the room, the deck list, the first full state) is far back in the log.
  const filler = (n: number) => Array.from({ length: n }, (_, i) => state(1, [zone(31, 'Hand', 1, [50, 60 + (i % 2)])], [obj(60 + (i % 2), 300)]))
  const lastDraw = state(1, [zone(31, 'Hand', 1, [50, 51]), zone(32, 'Library', 1, [2, 3, 4])], [obj(51, 300)])

  it('a game whose start is further back than the first look reads further back and finds it', async () => {
    const logs = source(...start, ...filler(40), lastDraw)
    const live = new LiveGame(logs, 1000, 'tracker', { backlog: 2000, deepBacklog: 1_000_000 })
    await live.tick()
    expect(live.game()?.deck.size).toBe(3)
    expect(live.game()?.left).toBe(3)
    expect(live.missingStart).toBe(false)
    // It then follows the log from where it is, as usual.
    logs.append(text(state(1, [zone(32, 'Library', 1, [3, 4])])))
    await live.tick()
    expect(live.game()?.left).toBe(2)
  })

  it('a start that is out of reach: no list, and it says the start is missing until the next game', async () => {
    const logs = source(...start, ...filler(200), lastDraw)
    const live = new LiveGame(logs, 1000, 'tracker', { backlog: 2000, deepBacklog: 6000 })
    await live.tick()
    expect(live.game()?.deck.size ?? 0).toBe(0)
    expect(live.missingStart).toBe(true)
    // The next match is read from its start: tracked, nothing missing.
    logs.append(text(playing('m2', EVENT), connect(DECK), gsm('m2', 1, true, { type: 'GameStateType_Full', zones: [zone(32, 'Library', 1, [1, 2, 3, 4, 5])], gameObjects: [] })))
    await live.tick()
    expect(live.game()?.left).toBe(5)
    expect(live.missingStart).toBe(false)
  })

  it('a long first look is read in parts, with a pause between them, and ends in the same place', async () => {
    const logs = source(...start, ...filler(40), lastDraw)
    let pauses = 0
    const live = new LiveGame(logs, 1000, 'tracker', { chunkLines: 10, pause: async () => void pauses++ })
    await live.tick()
    expect(pauses).toBeGreaterThan(5)
    expect(live.game()?.left).toBe(3)
    expect(live.game()?.remaining).toEqual(new Map([[100, 1], [200, 1], [300, 1]]))
  })

  it('a source that cannot be followed (no log, or one without tail) leaves it empty', async () => {
    const none = new LiveGame(new InMemoryLogSource())
    await none.tick()
    expect(none.game()).toBeNull()
    const logs = source(...start)
    ;(logs as { tail?: unknown }).tail = undefined
    const live = new LiveGame(logs)
    await live.tick()
    expect(live.game()).toBeNull()
  })

  it('start and stop run on the given timers; a stop keeps the game read so far', async () => {
    const logs = source(...start)
    const live = new LiveGame(logs)
    const set: number[] = []
    const cleared: number[] = []
    const timers = { setInterval: (_fn: () => void, ms: number) => (set.push(ms), 7), clearInterval: (h: number) => void cleared.push(h) }
    live.start(timers)
    expect(live.running).toBe(true)
    await live.tick()
    live.reschedule(timers)
    live.stop()
    expect([set, cleared, live.running]).toEqual([[1000, 1000], [7, 7], false])
    expect(live.game()?.left).toBe(4)
  })
})
