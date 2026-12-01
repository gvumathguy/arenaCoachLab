import { describe, expect, it } from 'vitest'
import { DraftWatch } from './draftWatch'
import { InMemoryLogSource } from './logSource'

const line = (o: unknown) => `[UnityCrossThreadLogger]==> Event ${JSON.stringify(o)}\n`
const pack = (event: string) => line({ EventName: event, DraftPack: [1, 2, 3], PackNumber: 0, PickNumber: 0 })
const done = line({ DraftStatus: 'Completed', PickedCards: [1] })
const sealed = (event: string) => line({ InternalEventName: event, CurrentModule: 'DeckSelect', CardPool: Array.from({ length: 84 }, (_, i) => i + 1) })

describe('DraftWatch', () => {
  it('announces a draft that starts while watching, once', async () => {
    const src = new InMemoryLogSource([{ name: 'Player.log', text: '' }])
    const w = new DraftWatch(src, 60_000)
    await w.tick()
    expect(w.started).toBeNull()
    src.useFiles([{ name: 'Player.log', text: pack('PremierDraft_DSK_20240924') }])
    await w.tick()
    expect(w.started).toMatchObject({ event: 'PremierDraft_DSK_20240924', sealed: false })
    expect(w.started?.label).toMatch(/Premier Draft/)
    w.dismiss()
    src.useFiles([{ name: 'Player.log', text: pack('PremierDraft_DSK_20240924') + line({ EventId: 'PremierDraft_DSK_20240924', PickInfo: { CardId: 1, PackNumber: 1, PickNumber: 1 } }) }])
    await w.tick()
    expect(w.started).toBeNull()
  })

  it('announces a draft already in progress when the app opens, but not a finished one', async () => {
    const inProgress = new DraftWatch(new InMemoryLogSource([{ name: 'Player.log', text: pack('QuickDraft_FDN_1') }]), 60_000)
    await inProgress.tick()
    expect(inProgress.started?.event).toBe('QuickDraft_FDN_1')
    localStorage.clear()
    const finished = new DraftWatch(new InMemoryLogSource([{ name: 'Player.log', text: pack('QuickDraft_FDN_2') + done }]), 60_000)
    await finished.tick()
    expect(finished.started).toBeNull()
  })

  it('announces a Sealed pool only when it appears after watching began', async () => {
    const old = new DraftWatch(new InMemoryLogSource([{ name: 'Player.log', text: sealed('Sealed_FDN_old') }]), 60_000)
    await old.tick()
    expect(old.started).toBeNull()
    const src = new InMemoryLogSource([{ name: 'Player.log', text: line({ hello: 1 }) }])
    const w = new DraftWatch(src, 60_000)
    await w.tick()
    src.useFiles([{ name: 'Player.log', text: line({ hello: 1 }) + sealed('Sealed_FDN_new') }])
    await w.tick()
    expect(w.started).toMatchObject({ event: 'Sealed_FDN_new', sealed: true })
  })

  it('remembers announced drafts across visits', async () => {
    const text = pack('QuickDraft_X_9')
    const a = new DraftWatch(new InMemoryLogSource([{ name: 'Player.log', text }]), 60_000)
    await a.tick()
    expect(a.started).not.toBeNull()
    const b = new DraftWatch(new InMemoryLogSource([{ name: 'Player.log', text }]), 60_000)
    await b.tick()
    expect(b.started).toBeNull()
  })
})
