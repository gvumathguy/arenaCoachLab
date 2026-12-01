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
