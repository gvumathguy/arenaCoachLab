import { Listeners } from './listeners'

/** How often auto-sync checks the log on its own (games also arrive when a match ends). */
export const AUTO_SYNC_MS = 30 * 60_000

/** What auto-sync needs from Sync: a quiet run, and why the last one saved nothing. */
export interface QuietSync {
  syncQuietly(): Promise<unknown>
  readonly problem?: string | null
}

/** Where the wait for the next automatic sync is. */
export interface AutoSyncState {
  /** Auto-sync is on (Settings) and its timer is running. */
  readonly running: boolean
  /** When the current wait started (ms); null while a sync runs or when stopped. */
  readonly cycleStart: number | null
  readonly intervalMs: number
  /** Why it's waiting without counting: the tab is hidden, or the browser needs a click to read the folder. */
  readonly paused: 'hidden' | 'permission' | null
  /** Why the last automatic sync broke, when it threw (a Sync's own problems are on the Sync service); null once one works. */
  readonly lastError: string | null
  /** 0–1 through the current wait at `now`; null when not counting. */
  progressAt(now: number): number | null
  subscribe(fn: () => void): () => void
}

/**
 * Auto-sync: while the page is open and visible, every `intervalMs` (30 min) a
 * quiet Sync that reads nothing when the log hasn't changed and never asks for
 * permission. It's a backstop: new games arrive the moment a match ends through
 * the match-end watch. Paused while the tab is hidden (Arena in front counts);
 * coming back syncs at once. One timer per wait (`cycleStart`, `progressAt`).
 * Opening the site syncs at once too (`syncNow`, from `runAutoSync`).
 */
export class AutoSync implements AutoSyncState {
  private timer: ReturnType<typeof setTimeout> | null = null
  private listeners = new Listeners()
  private readonly sync: QuietSync
  readonly intervalMs: number
  private readonly now: () => number
  private on = false
  cycleStart: number | null = null
  paused: 'hidden' | 'permission' | null = null
  lastError: string | null = null

  constructor(sync: QuietSync, intervalMs = AUTO_SYNC_MS, opts: { now?: () => number } = {}) {
    this.sync = sync
    this.intervalMs = intervalMs
    this.now = opts.now ?? Date.now
  }

  get running() {
    return this.on
  }

  subscribe = (fn: () => void) => this.listeners.subscribe(fn)

  progressAt(now: number): number | null {
    if (this.cycleStart == null || this.paused === 'hidden') return null
    return Math.min(1, Math.max(0, (now - this.cycleStart) / this.intervalMs))
  }

  start() {
    if (this.on) return
    this.on = true
    if (typeof document !== 'undefined') document.addEventListener('visibilitychange', this.onVisibility)
    this.wait()
  }

  /** A quiet sync now, then the usual wait (the site was just opened). In a hidden tab it runs when the tab is shown. */
  syncNow() {
    if (!this.on) return
    if (this.timer) clearTimeout(this.timer)
    void this.fire()
  }

  private opened = false
  /**
   * The site was just opened: sync now when `should` (a folder is connected
   * and auto-sync is on). Counts once per page load, however often it's
   * called (the wiring may run again on a remount).
   */
  syncOnOpen(should: boolean) {
    if (this.opened) return
    this.opened = true
    if (should) this.syncNow()
  }

  stop() {
    this.on = false
    if (this.timer) clearTimeout(this.timer)
    this.timer = null
    this.cycleStart = null
    this.paused = null
    if (typeof document !== 'undefined') document.removeEventListener('visibilitychange', this.onVisibility)
    this.listeners.notify()
  }

  private hidden = () => typeof document !== 'undefined' && document.visibilityState === 'hidden'

  private onVisibility = () => {
    if (!this.on) return
    if (this.hidden()) {
      if (this.timer) clearTimeout(this.timer)
      this.timer = null
      this.paused = 'hidden'
      this.listeners.notify()
    } else if (this.paused === 'hidden') {
      this.paused = null
      // Back from Arena (or another tab): check for new games now, then wait as usual.
      void this.fire()
    }
  }

  private wait() {
    if (!this.on) return
    if (this.timer) clearTimeout(this.timer)
    if (this.hidden()) {
      this.paused = 'hidden'
      this.cycleStart = null
      this.listeners.notify()
      return
    }
    this.cycleStart = this.now()
    this.listeners.notify()
    this.timer = setTimeout(() => void this.fire(), this.intervalMs)
  }

  private async fire() {
    this.timer = null
    if (!this.on) return
    if (this.hidden()) return this.wait()
    this.cycleStart = null
    this.listeners.notify()
    try {
      await this.sync.syncQuietly()
      this.lastError = null
    } catch (e) {
      // The next wait tries again; meanwhile the reason is kept, so nothing fails quietly.
      this.lastError = e instanceof Error ? e.message : String(e)
    }
    if (!this.on) return
    this.paused = this.sync.problem === 'needs-permission' || this.sync.problem === 'denied' ? 'permission' : null
    this.wait()
  }
}

/** What `runAutoSync` wires together (the app's services have all of it). */
export interface AutoSyncWiring {
  autoSync?: { start(): void; stop(): void; syncOnOpen?(should: boolean): void }
  matchEndWatch?: { start(): void; stop(): void }
  settings: { get(): { autoSync: boolean }; subscribe(fn: () => void): () => void }
  logs: { kind(): string; ready?(): boolean; subscribe(fn: () => void): () => void }
}

/**
 * Runs auto-sync while the page is open, following the Settings switch: the
 * timed sync (a backstop) and the match-end watch (which needs a folder).
 * When the site opens with a folder connected and auto-sync on, it syncs once
 * straight away, as the live app does after sign-in: games played while the
 * site was closed arrive on open. Returns the function that stops it all.
 */
export function runAutoSync({ autoSync: auto, matchEndWatch: watch, settings, logs }: AutoSyncWiring): () => void {
  if (!auto) return () => {}
  const apply = () => {
    const on = settings.get().autoSync
    const folder = logs.kind() === 'folder'
    if (on) auto.start()
    else auto.stop()
    if (on && folder) watch?.start()
    else watch?.stop()
    // Once, when the remembered folder has been looked up (a moment after the page loads).
    if (logs.ready?.() ?? true) auto.syncOnOpen?.(on && folder)
  }
  apply()
  const off = settings.subscribe(apply)
  const offLogs = logs.subscribe(apply)
  return () => {
    off()
    offLogs()
    auto.stop()
    watch?.stop()
  }
}
