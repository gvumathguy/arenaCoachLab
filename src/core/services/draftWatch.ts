import type { DraftState } from '../log/draftLog'
import { classifyEvent } from '../log/eventFormat'
import { Listeners } from './listeners'
import { LiveDraft } from './liveDraft'
import type { LogSource } from './logSource'

export interface DraftStart {
  event: string
  /** "Premier Draft · DSK", "Sealed · FDN". */
  label: string
  sealed: boolean
}

const SEEN_KEY = 'acl-drafts-announced'

/**
 * Notices a Draft or Sealed event starting in the log while the app is open
 * (any page), so the app can offer the overlay. Once per event; a draft already
 * finished when watching began is never announced, and a Sealed pool only when
 * it appears after watching began.
 */
export class DraftWatch {
  private live: LiveDraft
  private listeners = new Listeners()
  private first = true
  private seen: Set<string>
  started: DraftStart | null = null

  constructor(source: LogSource, everyMs = 5000) {
    this.live = new LiveDraft(source, everyMs, 'draft-watch')
    this.seen = DraftWatch.readSeen()
    this.live.subscribe(() => this.check(this.live.state()))
  }

  private static readSeen(): Set<string> {
    try {
      return new Set(JSON.parse(localStorage.getItem(SEEN_KEY) ?? '[]') as string[])
    } catch {
      return new Set()
    }
  }
  private remember(event: string) {
    this.seen.add(event)
    try {
      localStorage.setItem(SEEN_KEY, JSON.stringify([...this.seen].slice(-50)))
    } catch {
      /* fine */
    }
  }

  /** Decides whether this state is a new draft to announce (exposed for tests). */
  check(s: DraftState | null) {
    const first = this.first
    this.first = false
    if (!s || !s.event || this.seen.has(s.event)) return
    if (s.complete && (!s.sealed || first)) return
    this.remember(s.event)
    const info = classifyEvent(s.event)
    this.started = { event: s.event, label: info.displayName, sealed: s.sealed }
    this.listeners.notify()
  }

  dismiss() {
    this.started = null
    this.listeners.notify()
  }

  start() {
    this.live.start()
  }
  stop() {
    this.live.stop()
  }
  /** One look at the log now (tests). */
  tick() {
    return this.live.tick()
  }
  subscribe = (fn: () => void) => this.listeners.subscribe(fn)
  snapshot = () => this.started?.event ?? ''
}
