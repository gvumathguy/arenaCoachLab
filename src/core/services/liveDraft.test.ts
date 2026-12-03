import { expect, it } from 'vitest'
import { InMemoryLogSource } from './logSource'
import { DRAFT_BACKLOG, LiveDraft } from './liveDraft'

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

it('a long log is not read again: the end once, then only what Arena added', async () => {
  const filler = `${'x'.repeat(199)}\n`.repeat(60_000) // 12 MB of other lines
  const text = `DETAILED LOGS: ENABLED\n${filler}${line({ EventName: 'QuickDraft_DSK_1', DraftPack: [1, 2], PackNumber: 0, PickNumber: 0 })}\n`
  const src = new InMemoryLogSource([{ name: 'Player.log', text }])
  const given: number[] = []
  const tail = src.tail.bind(src)
  src.tail = async (reader, opts) => {
    const t = await tail(reader, opts)
    if (t) given.push(t.text.length)
    return t
  }
  let wholeReads = 0
  const read = src.read.bind(src)
  src.read = async (opts) => {
    wholeReads++
    return read(opts)
  }
  const live = new LiveDraft(src, 10_000)
  await live.tick()
  expect(live.status).toBe('watching')
  expect(live.state()?.pack).toEqual([1, 2])
  expect(live.detailedLogs).toBe(true)
  // The first look reads the end of the log, not all of it.
  expect(given).toHaveLength(1)
  expect(given[0]).toBeLessThanOrEqual(DRAFT_BACKLOG)
  expect(given[0]).toBeLessThan(text.length)
  await live.tick() // nothing new: nothing read
  expect(given).toHaveLength(1)
  const pick = `${line({ EventId: 'QuickDraft_DSK_1', PickInfo: { CardId: 1, PackNumber: 1, PickNumber: 1 } })}\n`
  src.append(pick)
  await live.tick()
  expect(live.state()?.picked).toEqual([1])
  expect(given).toEqual([given[0], pick.length])
  expect(wholeReads).toBe(0)
})

it('a line Arena is still writing waits for its end', async () => {
  const src = new InMemoryLogSource([{ name: 'Player.log', text: 'start\n' }])
  const live = new LiveDraft(src, 10_000)
  await live.tick()
  const full = line({ EventName: 'QuickDraft_DSK_1', DraftPack: [7], PackNumber: 0, PickNumber: 0 })
  src.append(full.slice(0, 40))
  await live.tick()
  expect(live.state()).toBeNull()
  src.append(`${full.slice(40)}\n`)
  await live.tick()
  expect(live.state()?.pack).toEqual([7])
})

it('says when Detailed Logs is off, and why the log cannot be followed', async () => {
  const off = new LiveDraft(new InMemoryLogSource([{ name: 'Player.log', text: 'DETAILED LOGS: DISABLED\nsomething\n' }]), 10_000)
  await off.tick()
  expect(off.status).toBe('watching')
  expect(off.detailedLogs).toBe(false)
  const src = new InMemoryLogSource([{ name: 'Player.log', text: 'no header here\n' }])
  const live = new LiveDraft(src, 10_000)
  await live.tick()
  expect(live.detailedLogs).toBeNull()
  let seen = 0
  live.subscribe(() => seen++)
  for (const why of ['needs-permission', 'denied', 'stuck', 'no-log', 'failed'] as const) {
    src.tailStatus = () => why
    src.tail = async () => null
    await live.tick()
    expect(live.status).toBe(why)
  }
  expect(seen).toBe(5)
})

it('an uploaded log (it cannot grow) is read once, as before', async () => {
  const text = `${line({ EventName: 'QuickDraft_DSK_1', DraftPack: [1, 2], PackNumber: 0, PickNumber: 0 })}\n`
  const src = new InMemoryLogSource([{ name: 'Player.log', text }])
  src.tail = async () => null
  src.tailStatus = () => 'static'
  const live = new LiveDraft(src, 10_000)
  await live.tick()
  expect(live.status).toBe('watching')
  expect(live.state()?.pack).toEqual([1, 2])
})

it('reconnect asks the source for access again and looks at once', async () => {
  const text = `${line({ EventName: 'QuickDraft_DSK_1', DraftPack: [4], PackNumber: 0, PickNumber: 0 })}\n`
  const src = new InMemoryLogSource([{ name: 'Player.log', text }])
  let allowed = false
  const tail = src.tail.bind(src)
  src.tail = async (r, o) => (allowed ? tail(r, o) : null)
  src.tailStatus = () => (allowed ? 'ok' : 'needs-permission')
  src.allow = async () => (allowed = true)
  const live = new LiveDraft(src, 10_000)
  await live.tick()
  expect(live.status).toBe('needs-permission')
  expect(await live.reconnect()).toBe(true)
  expect(live.status).toBe('watching')
  expect(live.state()?.pack).toEqual([4])
})

it('after a reload mid-draft, reads much further back once when the picks before the window are missing (Quick Draft)', async () => {
  const ev = 'QuickDraft_DSK_1'
  const early: string[] = []
  for (let i = 0; i < 7; i++) {
    early.push(line({ EventName: ev, DraftPack: [100 + i, 200 + i], PackNumber: 0, PickNumber: i }))
    early.push(line({ EventId: ev, PickInfo: { CardId: 100 + i, PackNumber: 1, PickNumber: i + 1 } }))
  }
  const filler = Array.from({ length: 40 }, (_, i) => `[UnityCrossThreadLogger] noise ${i} ${'x'.repeat(100)}`)
  const text = [...early, ...filler, line({ EventName: ev, DraftPack: [300, 301], PackNumber: 0, PickNumber: 7 }), ''].join('\n')
  const src = new InMemoryLogSource([{ name: 'Player.log', text }])
  const asked: (number | undefined)[] = []
  const tail = src.tail.bind(src)
  src.tail = (r, o) => {
    asked.push(o?.backlog)
    return tail(r, o)
  }
  const live = new LiveDraft(src, 10_000, 'overlay', Date.now, { backlog: 2000, deepBacklog: 1_000_000 })
  await live.tick()
  expect(live.state()).toMatchObject({ pack: [300, 301], packNumber: 1, pickNumber: 8, picked: [100, 101, 102, 103, 104, 105, 106] })
  expect(asked).toEqual([2000, 1_000_000])
  // Only once: the next look reads what was added.
  await live.tick()
  expect(asked).toEqual([2000, 1_000_000, 2000])
})

it('does not read further back when the window holds the draft from its first pick', async () => {
  const src = new InMemoryLogSource([{ name: 'Player.log', text: `${line({ EventName: 'QuickDraft_DSK_1', DraftPack: [1, 2], PackNumber: 0, PickNumber: 0 })}\n` }])
  const asked: (number | undefined)[] = []
  const tail = src.tail.bind(src)
  src.tail = (r, o) => {
    asked.push(o?.backlog)
    return tail(r, o)
  }
  const live = new LiveDraft(src, 10_000, 'overlay', Date.now, { backlog: 2000, deepBacklog: 1_000_000 })
  await live.tick()
  expect(asked).toEqual([2000])
})
