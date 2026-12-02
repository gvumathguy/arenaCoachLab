import { expect, it } from 'vitest'
import { InMemoryLogSource } from './logSource'
import { LiveDraft } from './liveDraft'

const line = (o: unknown) => `[UnityCrossThreadLogger]==> Event ${JSON.stringify(o)}`

it('reads only what the log added, and follows a new file from the start', async () => {
  let text = `${line({ EventName: 'QuickDraft_DSK_1', DraftPack: [1, 2], PackNumber: 0, PickNumber: 0 })}\n`
  const src = new InMemoryLogSource([{ name: 'Player.log', text }])
  const live = new LiveDraft(src, 10_000)
  await live.tick()
  expect(live.status).toBe('watching')
  expect(live.state()?.pack).toEqual([1, 2])
  text += `${line({ EventId: 'QuickDraft_DSK_1', PickInfo: { CardId: 1, PackNumber: 1, PickNumber: 1 } })}\n`
  src.useFiles([{ name: 'Player.log', text }])
  await live.tick()
  expect(live.state()?.picked).toEqual([1])
  src.useFiles([{ name: 'Player.log', text: `${line({ EventName: 'QuickDraft_FDN_2', DraftPack: [9], PackNumber: 0, PickNumber: 0 })}\n` }])
  await live.tick()
  expect(live.state()).toMatchObject({ event: 'QuickDraft_FDN_2', picked: [] })
})

it('says when there is no log to watch', async () => {
  const live = new LiveDraft(new InMemoryLogSource(), 10_000)
  await live.tick()
  expect(live.status).toBe('no-source')
})

it('runs its timer on the scheduler it is given (the pop-up window), and back on stop', async () => {
  const calls: string[] = []
  const timers = {
    setInterval: (fn: () => void, ms: number) => { calls.push(`set ${ms}`); void fn; return 7 },
    clearInterval: (h: number) => { calls.push(`clear ${h}`) },
  }
  const live = new LiveDraft(new InMemoryLogSource(), 1000)
  live.start(timers)
  expect(calls).toEqual(['set 1000'])
  live.start(timers) // already running: nothing
  expect(calls).toEqual(['set 1000'])
  live.stop()
  expect(calls).toEqual(['set 1000', 'clear 7'])
})

it('remembers when it last read the log (ok or unchanged), not when the source is missing', async () => {
  let now = 1000
  const src = new InMemoryLogSource([{ name: 'Player.log', text: `${line({ EventName: 'QuickDraft_DSK_1', DraftPack: [1], PackNumber: 0, PickNumber: 0 })}\n` }])
  const live = new LiveDraft(src, 10_000, 'overlay', () => now)
  expect(live.lastReadAt).toBeNull()
  await live.tick()
  expect(live.lastReadAt).toBe(1000)
  now = 2500
  await live.tick() // unchanged
  expect(live.lastReadAt).toBe(2500)
  const none = new LiveDraft(new InMemoryLogSource(), 10_000, 'overlay', () => now)
  await none.tick()
  expect(none.lastReadAt).toBeNull()
})

it('moves a running timer to another scheduler without stopping the watch', async () => {
  const log: string[] = []
  const mk = (name: string) => ({ setInterval: () => { log.push(`${name} set`); return 1 }, clearInterval: () => { log.push(`${name} clear`) } })
  const live = new LiveDraft(new InMemoryLogSource(), 1000)
  live.reschedule(mk('pip')) // not running: nothing
  expect(log).toEqual([])
  live.start(mk('tab'))
  live.reschedule(mk('pip'))
  expect(log).toEqual(['tab set', 'tab clear', 'pip set'])
  expect(live.running).toBe(true)
  live.stop()
  expect(log.at(-1)).toBe('pip clear')
})
