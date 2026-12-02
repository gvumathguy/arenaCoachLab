import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import { setRealClock } from '../clock'
import { AutoSync } from './autoSync'
import { InMemoryCardService } from './cardService'
import { InMemoryDeckRepository } from './deckRepository'
import { InMemoryLogSource, type ReadResult } from './logSource'
import { LogSyncService } from './logSyncService'

const text = readFileSync(join(__dirname, '../log/fixtures/player_full.log'), 'utf8')
const cards = new InMemoryCardService()

afterEach(() => {
  localStorage.clear()
  setRealClock(false)
})

/** A source whose next read answers `next` (then the real log), and can say it had to ask for "Allow". */
class Scripted extends InMemoryLogSource {
  next: ReadResult | null = null
  asked = false
  async read(opts: { quiet?: boolean; reader?: string } = {}): Promise<ReadResult> {
    if (this.next) return this.next
    const r = await super.read(opts)
    return r.kind === 'ok' && this.asked ? { ...r, asked: true } : r
  }
}
const service = (source: InMemoryLogSource) => new LogSyncService(source, cards, new InMemoryDeckRepository([], []), { minStepMs: 0 })
function scripted() {
  const source = new Scripted([{ name: 'Player.log', text }])
  return { source, sync: service(source) }
}

describe('what a Sync tells the player about the folder and the Arena account', () => {
  it('a blocked folder is its own problem, apart from "needs one click"; a quiet sync reports it without phases', async () => {
    const { source, sync } = scripted()
    source.next = { kind: 'denied' }
    await sync.sync()
    expect(sync.problem).toBe('denied')
    const phases: string[] = []
    sync.subscribe(() => phases.push(sync.phase))
    await sync.syncQuietly()
    expect(sync.problem).toBe('denied')
    expect(phases.every((p) => p === 'idle')).toBe(true)
    source.next = null
    await sync.sync()
    expect(sync.problem).toBeNull()
  })

  it('auto-sync counts a blocked folder as paused for permission', async () => {
    const auto = new AutoSync({ problem: 'denied', syncQuietly: async () => {} }, 60_000)
    auto.start()
    auto.syncNow()
    await new Promise((r) => setTimeout(r, 0))
    expect(auto.paused).toBe('permission')
    auto.stop()
  })

  it('shows the "Allow on every visit" tip once, after the first Sync that had to ask', async () => {
    const { source, sync } = scripted()
    source.asked = true
    await sync.sync()
    expect(sync.allowTip).toBe(true)
    await sync.sync()
    expect(sync.allowTip).toBe(false)
    // A later visit (a new service over the same browser storage): already shown.
    const later = service(source)
    await later.sync()
    expect(later.allowTip).toBe(false)
  })

  it('no tip when the browser already allowed the folder', async () => {
    const { sync } = scripted()
    await sync.sync()
    expect(sync.allowTip).toBe(false)
  })

  it('remembers whose Arena account the log belongs to, across visits, until a reset', async () => {
    const { source, sync } = scripted()
    expect(sync.syncedFrom).toBeNull()
    await sync.sync()
    expect(sync.syncedFrom).toMatchObject({ tag: 'TestPlayer#12345', logs: 1 })
    expect(Date.parse(sync.syncedFrom!.at)).not.toBeNaN()
    const later = service(source)
    expect(later.syncedFrom).toMatchObject({ tag: 'TestPlayer#12345', logs: 1 })
    later.reset()
    expect(later.syncedFrom).toBeNull()
    expect(service(source).syncedFrom).toBeNull()
  })
})
