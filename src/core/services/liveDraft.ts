import { DraftLogReader, type DraftState } from '../log/draftLog'
import { Listeners } from './listeners'
import type { LogSource } from './logSource'

/**
 * The draft as it happens, for the overlay (live: live_draft.dart): while
 * started, looks at Player.log every second and reads only what Arena added
 * since the last look. Nothing is written anywhere.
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

export class LiveDraft {
  private reader = new DraftLogReader()
  private timer: { handle: number; timers: Scheduler } | null = null
  private seenLength = 0
  private head = ''
  private listeners = new Listeners()
  private busy = false
  status: 'idle' | 'watching' | 'no-source' | 'needs-permission' = 'idle'
  /** When the log was last read (a new part or nothing new); null before the first read. Drives the pop-up's Paused dot. */
  lastReadAt: number | null = null
  private readonly source: LogSource
  private readonly everyMs: number
  private readonly readerName: string
  private readonly now: () => number
  constructor(source: LogSource, everyMs = 1000, readerName = 'overlay', now: () => number = Date.now) {
    this.source = source
    this.everyMs = everyMs
    this.readerName = readerName
    this.now = now
  }
  state = (): DraftState | null => this.reader.state
  subscribe = (fn: () => void) => this.listeners.subscribe(fn)
  snapshot = () => `${this.status}|${JSON.stringify(this.reader.state)}`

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

  /** One look at the log (exposed for tests). */
  async tick() {
    if (this.busy) return
    this.busy = true
    try {
      const r = await this.source.read({ quiet: true, reader: this.readerName })
      const before = this.snapshot()
      if (r.kind === 'no-source') this.status = 'no-source'
      else if (r.kind === 'needs-permission') this.status = 'needs-permission'
      else if (r.kind === 'ok') {
        this.status = 'watching'
        this.lastReadAt = this.now()
        const text = r.files[r.files.length - 1]?.text ?? ''
        // Same file grown: read only the new part. A new or rotated file: read it all.
        const sameFile = text.length >= this.seenLength && text.startsWith(this.head)
        if (!sameFile) {
          this.reader = new DraftLogReader()
          this.seenLength = 0
        }
        const fresh = text.slice(this.seenLength)
        this.reader.feed(fresh.split(/\r?\n/))
        this.seenLength = text.length
        this.head = text.slice(0, 256)
      } else if (r.kind === 'unchanged') {
        this.lastReadAt = this.now()
        if (this.status !== 'watching') this.status = 'watching'
      }
      if (this.snapshot() !== before) this.listeners.notify()
    } finally {
      this.busy = false
    }
  }
}
