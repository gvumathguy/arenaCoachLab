import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { FIXTURE_DECKS, FIXTURE_MATCHES } from '../core/fixtures'
import { createFakeServices, type AppServices } from '../core/services/appServices'
import { AutoSync } from '../core/services/autoSync'
import { InMemoryCardService } from '../core/services/cardService'
import { InMemoryDeckRepository, PlayerDeckRepository, SwitchableDeckRepository } from '../core/services/deckRepository'
import { InMemoryLogSource, type FolderState, type PickResult, type ReadResult } from '../core/services/logSource'
import { LogSyncService } from '../core/services/logSyncService'

const fixture = (name: string) => readFileSync(join(__dirname, '../core/log/fixtures', name), 'utf8')
/** A log with three finished matches, by TestPlayer#12345. */
export const FULL_LOG = fixture('player_full.log')
/** A log written with Detailed Logs off. */
export const NO_DETAILED_LOG = fixture('player_no_detailed.log')

/** A connected folder whose state the test sets (the browser one needs the File System Access API). */
export class TestFolder extends InMemoryLogSource {
  state: FolderState = 'ok'
  name = 'MTGA Logs'
  /** What the folder picker answers. */
  nextPick: PickResult = 'ok'
  picks: unknown[] = []
  /** Whether a folder is connected (false: nothing yet, until a pick works). */
  connected: boolean
  /** What a read answers instead of the log, when set. */
  failWith: ReadResult | null = null
  /** The next read had to ask for "Allow". */
  asked = false
  constructor(opts: { state?: FolderState; connected?: boolean; text?: string } = {}) {
    super([{ name: 'Player.log', text: opts.text ?? FULL_LOG }])
    this.state = opts.state ?? 'ok'
    this.connected = opts.connected ?? true
  }
  kind = () => (this.connected ? ('folder' as const) : ('none' as const))
  label = () => `${this.name} folder`
  canPickFolder = () => true
  folderState = () => (this.connected ? this.state : null)
  folderName = () => (this.connected ? this.name : '')
  set(state: FolderState) {
    this.state = state
    this.changed()
  }
  pickFolder = async (opts?: unknown): Promise<PickResult> => {
    this.picks.push(opts)
    if (this.nextPick === 'ok' || this.nextPick === 'no-log') {
      this.connected = true
      this.failWith = null
      this.set(this.nextPick)
    }
    return this.nextPick
  }
  check = async () => {}
  async read(opts: { quiet?: boolean; reader?: string } = {}): Promise<ReadResult> {
    if (!this.connected) return { kind: 'no-source' }
    if (this.failWith) return this.failWith
    if (this.state !== 'ok') return { kind: this.state }
    const r = await super.read(opts)
    if (r.kind === 'ok' && this.asked) {
      this.asked = false
      return { ...r, asked: true }
    }
    return r
  }
}

/**
 * The app's own Sync (parser, import, problems) over `logs`, on fake everything
 * else. `player`: the player's own (empty) data is showing, as after a first visit's Sync.
 */
export function syncServices(logs: InMemoryLogSource, opts: { player?: boolean } = {}): AppServices & { sync: LogSyncService; decks: SwitchableDeckRepository } {
  const base = createFakeServices({ stepMs: 0, delayMs: 0 })
  const decks = new SwitchableDeckRepository(new InMemoryDeckRepository(FIXTURE_DECKS, FIXTURE_MATCHES), new PlayerDeckRepository(), opts.player ? 'player' : undefined)
  const cards = new InMemoryCardService()
  const sync = new LogSyncService(logs, cards, decks, { minStepMs: 0 })
  return { ...base, decks, logs, cards, sync, autoSync: new AutoSync(sync) }
}
