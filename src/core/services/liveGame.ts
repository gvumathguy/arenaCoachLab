import { MatchLogReader, type MatchGameState, type MatchLogOptions } from '../log/matchLog'
import { Listeners } from './listeners'
import type { Scheduler } from './liveDraft'
import { TAIL_BACKLOG, type LogSource } from './logSource'

const windowTimers = (): Scheduler => ({
  setInterval: (fn, ms) => setInterval(fn, ms) as unknown as number,
  clearInterval: (h) => clearInterval(h),
})

/** How far back it reads when the first look doesn't reach the game's start (a long game). */
export const DEEP_BACKLOG = 32 * 1024 * 1024
/** Lines read between two pauses on a long look. */
const CHUNK_LINES = 4000

/**
 * Lets the page breathe between two parts of a long read. A message channel,
 * not a timer: timers are slowed to once a second (or a minute) in a hidden tab.
 */
function breathe(): Promise<void> {
  return new Promise((resolve) => {
    if (typeof MessageChannel === 'undefined') {
      setTimeout(resolve, 0)
      return
    }
    const ch = new MessageChannel()
    ch.port1.onmessage = () => {
      ch.port1.close()
      resolve()
    }
    ch.port2.postMessage(null)
  })
}

export interface LiveGameOptions extends MatchLogOptions {
  /** How far back the first look reads (default 8 MB). */
  backlog?: number
  /** How far back it reads again when the game's start wasn't in the first look (default 32 MB). */
  deepBacklog?: number
  chunkLines?: number
  pause?: () => Promise<void>
}

/**
 * The game as it happens, for the deck tracker (live: the match half of
 * live_draft.dart). While started it looks at Player.log every second and
 * reads only what Arena added since the last look (`LogSource.tail`); the
 * first look reads the end of the log, so a game already under way shows, and
 * reads further back once when that game's start (its deck list) is not in it.
 * Needs a log that grows (a connected folder). Nothing is written anywhere.
 */
export class LiveGame {
  private reader: MatchLogReader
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
  private readonly opts: LiveGameOptions

  constructor(source: LogSource, everyMs = 1000, readerName = 'tracker', opts: LiveGameOptions = {}) {
    this.source = source
    this.everyMs = everyMs
    this.readerName = readerName
    this.opts = opts
    this.reader = new MatchLogReader(opts)
  }

  /** The game in progress, or the last one (null before any). */
  game = (): MatchGameState | null => this.reader.game
  /** The screen Arena last went to ("Home", "EventLanding", …). */
  scene = (): string | null => this.reader.scene
  /**
   * A game is under way, but its start (the deck list) is further back in the
   * log than was read, even after reading further: it can't be tracked. The
   * next game will be.
   */
  get missingStart(): boolean {
    return this.reader.missingStart
  }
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

  /** Reads `text` (after what was left of the last read); a long one in parts, pausing between them. */
  private async read(text: string): Promise<boolean> {
    const all = this.carry + text
    const cut = all.lastIndexOf('\n')
    this.carry = cut < 0 ? all : all.slice(cut + 1)
    if (cut < 0) return false
    const lines = all.slice(0, cut).split(/\r?\n/)
    const size = this.opts.chunkLines ?? CHUNK_LINES
    const reader = this.reader
    let changed = false
    for (let i = 0; i < lines.length; i += size) {
      if (i > 0) await (this.opts.pause ?? breathe)()
      if (reader.feed(lines.slice(i, i + size))) changed = true
    }
    return changed
  }

  /** One look at the log (exposed for tests). */
  async tick() {
    if (this.busy) return
    this.busy = true
    const before = `${this.reader.missingStart}`
    let changed = false
    try {
      const backlog = this.opts.backlog ?? TAIL_BACKLOG
      let t = await this.source.tail?.(this.readerName, { backlog })
      if (t) {
        const hadGame = this.reader.game != null || this.reader.scene != null
        if (t.reset) {
          this.reader = new MatchLogReader(this.opts)
          this.carry = ''
        }
        changed = (await this.read(t.text)) || (t.reset && hadGame)
        // The game began before the part read: once, read much further back for its start.
        const deep = this.opts.deepBacklog ?? DEEP_BACKLOG
        if (t.reset && this.reader.missingStart && deep > backlog) {
          t = await this.source.tail?.(this.readerName, { backlog: deep, restart: true })
          if (t) {
            this.reader = new MatchLogReader(this.opts)
            this.carry = ''
            await this.read(t.text)
            changed = true
          }
        }
      }
    } catch {
      /* the next look tries again */
    } finally {
      this.busy = false
      if (changed || !this.ready || before !== `${this.reader.missingStart}`) {
        this.ready = true
        this.version++
        this.listeners.notify()
      }
    }
  }
}
