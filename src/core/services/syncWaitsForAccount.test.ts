import { describe, expect, it } from 'vitest'
import { LogSyncService } from './logSyncService'
import { InMemoryLogSource } from './logSource'
import { InMemoryCardService } from './cardService'
import { InMemoryDeckRepository } from './deckRepository'

const parts = () => ({ source: new InMemoryLogSource([{ name: 'Player.log', text: '' }]), cards: new InMemoryCardService(), repo: new InMemoryDeckRepository([], []) })

describe('sync while the account is still loading (after a refresh)', () => {
  it('a quiet sync is not an error; it runs once the account is ready', async () => {
    let ready = false
    const { source, cards, repo } = parts()
    let reads = 0
    const read = source.read.bind(source)
    source.read = async (o) => { reads++; return read(o) }
    const sync = new LogSyncService(source, cards, repo, { minStepMs: 0, canSync: () => ready })
    await sync.syncQuietly()
    expect(sync.problem).toBeNull()
    expect(reads).toBe(0)
    sync.accountReady() // still not ready: nothing
    expect(reads).toBe(0)
    ready = true
    sync.accountReady()
    await new Promise((r) => setTimeout(r, 0))
    expect(reads).toBe(1)
    sync.accountReady() // only once
    await new Promise((r) => setTimeout(r, 0))
    expect(reads).toBe(1)
  })
  it('a press of Sync while signed out still says to sign in', async () => {
    const { source, cards, repo } = parts()
    const sync = new LogSyncService(source, cards, repo, { minStepMs: 0, canSync: () => false })
    await sync.sync()
    expect(sync.problem).toBe('failed')
  })
})
