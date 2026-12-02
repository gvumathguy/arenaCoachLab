import { MatchLogReader, type MatchGameState } from '../log/matchLog'
import { Listeners } from './listeners'
import type { Scheduler } from './liveDraft'
import type { LogSource } from './logSource'

const windowTimers = (): Scheduler => ({
  setInterval: (fn, ms) => setInterval(fn, ms) as unknown as number,
  clearInterval: (h) => clearInterval(h),
})

/**
 * The game as it happens, for the deck tracker (live: the match half of
 * live_draft.dart). While started it looks at Player.log every second and
 * reads only what Arena added since the last look (`LogSource.tail`); the
 * first look reads the end of the log, so a game already under way shows.
 * Needs a log that grows (a connected folder). Nothing is written anywhere.
 */
export class LiveGame {
  private reader = new MatchLogReader()
  private timer: { handle: number; timers: Scheduler } | null = null
  private listeners = new Listeners()
  private busy = false
  /** The end of the last read when it stopped mid-line. */
  private carry = ''
  private version = 0
  /** It has looked at the log since it last started: `game` and `scene` are current. */
  ready = false
  private readonly source: LogSource
  private readonly everyMs: number
  private readonly readerName: string

  constructor(source: LogSource, everyMs = 1000, readerName = 'tracker') {
    this.source = source
    this.everyMs = everyMs
    this.readerName = readerName
  }

  /** The game in progress, or the last one (null before any). */
  game = (): MatchGameState | null => this.reader.game
  /** The screen Arena last went to ("Home", "EventLanding", …). */
  scene = (): string | null => this.reader.scene
  subscribe = (fn: () => void) => this.listeners.subscribe(fn)
  snapshot = () => this.version

  get running() {
    return this.timer != null
  }
  start(timers: Scheduler = windowTimers()) {
    if (this.timer) return
    this.ready = false
    void this.tick()
    this.timer = { handle: timers.setInterval(() => void this.tick(), this.everyMs), timers }
  }
  /** Moves a running timer to another window's scheduler (the pop-up opens or closes); keeps the state. */
  reschedule(timers: Scheduler = windowTimers()) {
    if (!this.timer) return
    this.timer.timers.clearInterval(this.timer.handle)
    this.timer = { handle: timers.setInterval(() => void this.tick(), this.everyMs), timers }
  }
  /** Stops looking; what was read stays, and the next start carries on from there. */
  stop() {
    if (this.timer) this.timer.timers.clearInterval(this.timer.handle)
    this.timer = null
    this.ready = false
  }

  /** One look at the log (exposed for tests). */
  async tick() {
    if (this.busy) return
    this.busy = true
    let changed = false
    try {
      const t = await this.source.tail?.(this.readerName)
      if (t) {
        if (t.reset) {
          changed = this.reader.game != null || this.reader.scene != null
          this.reader = new MatchLogReader()
          this.carry = ''
        }
        const text = this.carry + t.text
        const cut = text.lastIndexOf('\n')
        this.carry = cut < 0 ? text : text.slice(cut + 1)
        if (cut >= 0 && this.reader.feed(text.slice(0, cut).split(/\r?\n/))) changed = true
      }
    } catch {
      /* the next look tries again */
    } finally {
      this.busy = false
      if (changed || !this.ready) {
        this.ready = true
        this.version++
        this.listeners.notify()
      }
    }
  }
}
