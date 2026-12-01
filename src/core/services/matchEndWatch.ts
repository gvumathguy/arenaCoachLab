import type { MatchResult } from '../models'
import type { DeckRepository } from './deckRepository'
import { Listeners } from './listeners'
import type { LogSource } from './logSource'

/** What a sync right after a match brought in. */
export interface MatchEnded {
  /** The new games, newest last. */
  games: MatchResult[]
  at: number
}

const DONE = /MatchGameRoomStateType_MatchCompleted/

/**
 * Syncs the moment a match ends: every `everyMs` it reads only what Player.log
 * gained, and when Arena writes the match-completed line it runs a quiet Sync
 * and reports the new games. Keeps going while the tab is hidden (Arena in
 * front); the browser slows hidden timers, to about once a minute after a while.
 */
export class MatchEndWatch {
  private timer: ReturnType<typeof setInterval> | null = null
  private listeners = new Listeners()
  private busy = false
  /** The end of the last read, in case the line was cut between two reads. */
  private carry = ''
  last: MatchEnded | null = null
  private readonly logs: LogSource
  private readonly sync: { syncQuietly(): Promise<unknown> }
  private readonly decks: Pick<DeckRepository, 'allMatches'>
  private readonly everyMs: number
  private readonly now: () => number

  constructor(logs: LogSource, sync: { syncQuietly(): Promise<unknown> }, decks: Pick<DeckRepository, 'allMatches'>, opts: { everyMs?: number; now?: () => number } = {}) {
    this.logs = logs
    this.sync = sync
    this.decks = decks
    this.everyMs = opts.everyMs ?? 2000
    this.now = opts.now ?? Date.now
  }

  subscribe = (fn: () => void) => this.listeners.subscribe(fn)
  get running() {
    return this.timer != null
  }

  start() {
    if (this.timer || !this.logs.peek) return
    void this.tick() // sets where the log ends now
    this.timer = setInterval(() => void this.tick(), this.everyMs)
  }

  stop() {
    if (this.timer) clearInterval(this.timer)
    this.timer = null
  }

  /** One look (exposed for tests). */
  async tick() {
    if (this.busy || !this.logs.peek) return
    this.busy = true
    try {
      const added = await this.logs.peek('match-end')
      if (!added) return
      const text = this.carry + added
      this.carry = text.slice(-120)
      if (!DONE.test(text)) return
      this.carry = ''
      const before = new Set(this.decks.allMatches().map((m) => m.id))
      await this.sync.syncQuietly()
      const fresh = this.decks.allMatches().filter((m) => !before.has(m.id)).sort((a, b) => a.playedAt.localeCompare(b.playedAt))
      if (!fresh.length) return
      this.last = { games: fresh, at: this.now() }
      this.listeners.notify()
    } catch {
      /* the next look tries again */
    } finally {
      this.busy = false
    }
  }
}
