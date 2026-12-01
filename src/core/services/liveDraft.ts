import { DraftLogReader, type DraftState } from '../log/draftLog'
import { Listeners } from './listeners'
import type { LogSource } from './logSource'

/**
 * The draft as it happens, for the overlay (live: live_draft.dart): while
 * started, looks at Player.log every second and reads only what Arena added
 * since the last look. Nothing is written anywhere.
 */
export class LiveDraft {
  private reader = new DraftLogReader()
  private timer: ReturnType<typeof setInterval> | null = null
  private seenLength = 0
  private head = ''
  private listeners = new Listeners()
  private busy = false
  status: 'idle' | 'watching' | 'no-source' | 'needs-permission' = 'idle'
  private readonly source: LogSource
  private readonly everyMs: number
  private readonly readerName: string
  constructor(source: LogSource, everyMs = 1000, readerName = 'overlay') {
    this.source = source
    this.everyMs = everyMs
    this.readerName = readerName
  }
  state = (): DraftState | null => this.reader.state
  subscribe = (fn: () => void) => this.listeners.subscribe(fn)
  snapshot = () => `${this.status}|${JSON.stringify(this.reader.state)}`

  start() {
    if (this.timer) return
    void this.tick()
    this.timer = setInterval(() => void this.tick(), this.everyMs)
  }
  stop() {
    if (this.timer) clearInterval(this.timer)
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
      } else if (r.kind === 'unchanged' && this.status !== 'watching') {
        this.status = 'watching'
      }
      if (this.snapshot() !== before) this.listeners.notify()
    } finally {
      this.busy = false
    }
  }
}
