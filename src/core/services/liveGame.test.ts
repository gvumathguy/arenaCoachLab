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
