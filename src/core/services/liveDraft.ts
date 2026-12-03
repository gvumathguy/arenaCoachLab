import { DraftLogReader, type DraftState } from '../log/draftLog'
import { Listeners } from './listeners'
import { TAIL_BACKLOG, type LogSource, type TailStatus } from './logSource'

/**
 * The draft as it happens, for the overlay (live: live_draft.dart): while
 * started, looks at Player.log every second and reads only what Arena added
 * since the last look (`LogSource.tail`; the first look reads the end of the
 * log, enough for a draft under way). Nothing is written anywhere.
 */
/** Where the one-second timer runs: the Lab tab's window, or the pop-up's (a visible window isn't throttled). */
export interface Scheduler {
  setInterval(fn: () => void, ms: number): number
  clearInterval(handle: number): void
}

const windowTimers = (): Scheduler => ({
  setInterval: (fn, ms) => setInterval(fn, ms) as unknown as number,
  clearInterval: (h) => clearInterval(h),
})

/** How far back the first look reads: the draft in progress (the live app reads 2 MB; a Sealed pool can sit further back). */
export const DRAFT_BACKLOG = TAIL_BACKLOG
/** How far back it reads, once, when the first look began after the draft's first pick (as LiveGame's DEEP_BACKLOG). */
export const DRAFT_DEEP_BACKLOG = 32 * 1024 * 1024

/**
 * 'watching': the log is being followed. Otherwise why not: nothing connected,
 * the browser wants the player's OK again, it blocks the folder, it never
 * answers about it, the folder has no Player.log, or the read failed.
 */
export type LiveDraftStatus = 'idle' | 'watching' | Exclude<TailStatus, 'ok' | 'static'>

export class LiveDraft {
  private reader = new DraftLogReader()
  private timer: { handle: number; timers: Scheduler } | null = null
  /** The end of the last read when it stopped mid-line. */
  private carry = ''
  /** Sources that can't be followed (an uploaded log): how much of the text was read, and how it began. */
  private seenLength = 0
  private head = ''
  private listeners = new Listeners()
  private busy = false
  status: LiveDraftStatus = 'idle'
  /**
   * What Arena's log says at its top: false when Detailed Logs is off (no
   * packs are logged), true when on, null until known.
   */
  detailedLogs: boolean | null = null
  /** When the log was last read (a new part or nothing new); null before the first read. Drives the pop-up's Paused dot. */
  lastReadAt: number | null = null
  private readonly source: LogSource
  private readonly everyMs: number
  private readonly readerName: string
  private readonly now: () => number
  private readonly backlog: number
  private readonly deepBacklog: number
  constructor(source: LogSource, everyMs = 1000, readerName = 'overlay', now: () => number = Date.now, opts: { backlog?: number; deepBacklog?: number } = {}) {
    this.source = source
    this.everyMs = everyMs
    this.readerName = readerName
    this.now = now
    this.backlog = opts.backlog ?? DRAFT_BACKLOG
    this.deepBacklog = opts.deepBacklog ?? DRAFT_DEEP_BACKLOG
  }
  state = (): DraftState | null => this.reader.state
  subscribe = (fn: () => void) => this.listeners.subscribe(fn)
  snapshot = () => `${this.status}|${this.detailedLogs}|${JSON.stringify(this.reader.state)}`

  get running() {
    return this.timer != null
  }
  start(timers: Scheduler = windowTimers()) {
    if (this.timer) return
    void this.tick()
    this.timer = { handle: timers.setInterval(() => void this.tick(), this.everyMs), timers }
  }
  /** Moves a running timer to another window's scheduler (the pop-up opens or closes); keeps the state. */
  reschedule(timers: Scheduler = windowTimers()) {
    if (!this.timer) return
    this.timer.timers.clearInterval(this.timer.handle)
    this.timer = { handle: timers.setInterval(() => void this.tick(), this.everyMs), timers }
  }
  stop() {
    if (this.timer) this.timer.timers.clearInterval(this.timer.handle)
    this.timer = null
    this.status = 'idle'
    this.listeners.notify()
  }

  /** Asks the browser for the log folder again (call from a click), then looks. Resolves whether it may be read. */
  async reconnect(): Promise<boolean> {
    const ok = (await this.source.allow?.()) ?? false
    await this.tick()
    return ok
  }

  private restart(top?: string) {
    this.reader = new DraftLogReader()
    this.carry = ''
    if (top != null) this.detailedLogs = top.includes('DETAILED LOGS: DISABLED') ? false : top.includes('DETAILED LOGS: ENABLED') ? true : null
  }

  /** Feeds whole lines; the rest waits for its end. */
  private feed(text: string) {
    const all = this.carry + text
    const cut = all.lastIndexOf('\n')
    this.carry = cut < 0 ? all : all.slice(cut + 1)
    if (cut >= 0) this.reader.feed(all.slice(0, cut).split(/\r?\n/))
  }

  /** One look at the log (exposed for tests). */
  async tick() {
    if (this.busy) return
    this.busy = true
    const before = this.snapshot()
    try {
      const t = this.source.tail ? await this.source.tail(this.readerName, { backlog: this.backlog, top: true }) : null
      const why: TailStatus = this.source.tail ? (this.source.tailStatus?.(this.readerName) ?? 'ok') : 'static'
      if (why === 'static') await this.readWhole()
      else if (why !== 'ok') this.status = why
      else {
        this.status = 'watching'
        this.lastReadAt = this.now()
        if (t) {
          if (t.reset) this.restart(t.top ?? '')
          this.feed(t.text)
          // Opened mid-draft (a reload): a Quick Draft's earlier picks sit before the part read. Once, read much further back.
          if (t.reset && this.reader.missingStart && this.deepBacklog > this.backlog) {
            const deep = await this.source.tail?.(this.readerName, { backlog: this.deepBacklog, restart: true, top: true })
            if (deep) {
              this.restart(deep.top ?? t.top ?? '')
              this.feed(deep.text)
            }
          }
        }
      }
    } catch {
      this.status = 'failed'
    } finally {
      this.busy = false
      if (this.snapshot() !== before) this.listeners.notify()
    }
  }

  /** A log that can't be followed (uploaded files): read whole when it changes, and only the new part fed. */
  private async readWhole() {
    const r = await this.source.read({ quiet: true, reader: this.readerName })
    if (r.kind === 'ok') {
      this.status = 'watching'
      this.lastReadAt = this.now()
      const text = r.files[r.files.length - 1]?.text ?? ''
      // Same file grown: read only the new part. A new or rotated file: read it all.
      const sameFile = text.length >= this.seenLength && text.startsWith(this.head)
      if (!sameFile) {
        this.restart(text.slice(0, 16 * 1024))
        this.seenLength = 0
      } else if (this.seenLength === 0) this.restart(text.slice(0, 16 * 1024))
      this.feed(text.slice(this.seenLength))
      this.seenLength = text.length
      this.head = text.slice(0, 256)
    } else if (r.kind === 'unchanged') {
      this.lastReadAt = this.now()
      this.status = 'watching'
    } else if (r.kind === 'no-source' || r.kind === 'needs-permission' || r.kind === 'denied' || r.kind === 'stuck' || r.kind === 'no-log' || r.kind === 'failed') {
      this.status = r.kind
    }
  }
}
