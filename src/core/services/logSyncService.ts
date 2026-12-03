import { setRealClock } from '../clock'
import { MtgaLogState, mergeLogs } from '../log/mtgaLogParser'
import { cardIds, importParsed } from '../log/toLab'
import type { ParsedLog } from '../log/types'
import type { CardService } from './cardService'
import type { ImportTarget } from './deckRepository'
import { Listeners } from './listeners'
import type { LogSource, LogText } from './logSource'
import type { SyncPhase, SyncService } from './syncService'
import type { ReplayStore } from './replayStore'

/** Why the last Sync didn't save anything. */
export type SyncProblem = 'no-source' | 'needs-permission' | 'denied' | 'stuck' | 'no-log' | 'no-detailed-logs' | 'empty' | 'failed' | 'not-saved'

/**
 * Problems with reaching the folder: over as soon as a read gets through, even
 * one that finds the log unchanged. Not `failed`: that stays until a Sync works.
 */
const READ_PROBLEMS: readonly (SyncProblem | null)[] = ['needs-permission', 'denied', 'stuck', 'no-log']

/** How this app names itself in the account's sync history (the live app writes "windows", "web (Chrome)"…). */
export const SYNC_SOURCE = 'web (Lab)'

/** Arena's Detailed Logs setting as the newest log shows it. */
export type DetailedLogs = 'on' | 'off' | null

export interface SyncReport {
  decks: number
  games: number
  playerName?: string
  unassigned: number
  linesRead: number
}

/** Whose Arena account the last log read belongs to, and when it was read (live app: the sync profile). */
export interface SyncedFrom {
  /** The Arena name with its number ("Name#12345"), when the log holds a login. */
  tag?: string
  /** The Wizards account id from the same login. */
  id?: string
  /** Log files read (Player.log, and Player-prev.log when it's there). */
  logs: number
  /** ISO time of that sync. */
  at: string
}

const FROM_KEY = 'acl-synced-from'
const ALLOW_TIP_KEY = 'acl-hint-allow-every-visit'

const optionalText = (v: unknown): v is string | undefined => v === undefined || typeof v === 'string'
/** A saved `SyncedFrom`, or null when what is stored isn't one (an older build, edited storage). */
function savedFrom(v: unknown): SyncedFrom | null {
  if (!v || typeof v !== 'object' || Array.isArray(v)) return null
  const f = v as Record<string, unknown>
  if (typeof f.at !== 'string' || Number.isNaN(Date.parse(f.at))) return null
  if (typeof f.logs !== 'number' || !Number.isFinite(f.logs)) return null
  if (!optionalText(f.tag) || !optionalText(f.id)) return null
  return { at: f.at, logs: f.logs, ...(f.tag === undefined ? {} : { tag: f.tag }), ...(f.id === undefined ? {} : { id: f.id }) }
}

/** Lets the page paint while a big log is parsed. */
const yieldToPage = () => new Promise<void>((r) => setTimeout(r, 0))

/** Parses log text a chunk of lines at a time, yielding between chunks. */
export async function parseLogAsync(text: string, chunkLines = 20_000): Promise<ParsedLog> {
  const s = new MtgaLogState()
  let start = 0
  let n = 0
  while (start <= text.length) {
    let end = text.indexOf('\n', start)
    if (end < 0) end = text.length
    s.line(text.substring(start, end))
    start = end + 1
    if (++n % chunkLines === 0) await yieldToPage()
  }
  return s.result()
}

/**
 * The real Sync: read Player.log (and Player-prev.log) → parse → resolve card
 * names → merge into the player's saved decks and games. Same phases as the
 * live app's sync_service.dart; nothing leaves the browser.
 */
export class LogSyncService implements SyncService {
  phase: SyncPhase = 'idle'
  lastSyncedAt: string | null = null
  lastAdded = 0
  problem: SyncProblem | null = null
  problemDetail = ''
  report: SyncReport | null = null
  /** Whether Arena's Detailed Logs is on, from the newest log read (null: not read yet). */
  detailedLogs: DetailedLogs = null
  /** Whose log was last read; kept across visits (this browser). */
  syncedFrom: SyncedFrom | null = null
  /**
   * True after the first Sync where the browser asked for "Allow" and got it:
   * time for the one-time tip to choose "Allow on every visit". Off again at the next Sync.
   */
  allowTip = false
  private inFlight: Promise<{ added: number }> | null = null
  /** Games added since the last save that worked. */
  private unsaved = 0
  private listeners = new Listeners()
  private readonly source: LogSource
  private readonly cards: CardService
  private readonly target: ImportTarget
  private readonly minStepMs: number
  /** With the backend on: what was read, for users/{uid}.logFingerprints (core/log/fingerprint.ts). */
  private readonly fingerprints?: (files: LogText[]) => Promise<Record<string, string>>
  private readonly replays?: ReplayStore
  private readonly canSync: () => boolean
  /** A quiet run was skipped because the account wasn't ready: run it when it is (`accountReady`). */
  private waitingForAccount = false
  private readonly onNewLog?: () => void

  /** `onNewLog`: called when a read found log text to parse (the player is playing: activity). `canSync`: false when there is nowhere to save (the backend is on and nobody is signed in); the log is then not read. */
  constructor(source: LogSource, cards: CardService, target: ImportTarget, opts: { minStepMs?: number; replays?: ReplayStore; canSync?: () => boolean; fingerprints?: (files: LogText[]) => Promise<Record<string, string>>; onNewLog?: () => void } = {}) {
    this.replays = opts.replays
    this.onNewLog = opts.onNewLog
    this.fingerprints = opts.fingerprints
    this.canSync = opts.canSync ?? (() => true)
    this.source = source
    this.cards = cards
    this.target = target
    // Each phase shows at least this long, so a fast Sync still reads as steps.
    this.minStepMs = opts.minStepMs ?? 350
    try {
      this.lastSyncedAt = localStorage.getItem('acl-last-sync')
      const d = localStorage.getItem('acl-detailed-logs')
      this.detailedLogs = d === 'on' || d === 'off' ? d : null
      this.syncedFrom = savedFrom(JSON.parse(localStorage.getItem(FROM_KEY) ?? 'null'))
    } catch {
      /* none */
    }
  }

  subscribe = (fn: () => void) => this.listeners.subscribe(fn)

  /** Sync from a click: may ask the browser for permission to read the folder. */
  sync(): Promise<{ added: number }> {
    return this.start(false)
  }

  /** Auto-sync tick: never asks for anything, skips when the log hasn't changed, shows no phases. */
  /** The account became ready (signed in, block check done): run the quiet sync that was skipped, if any. */
  accountReady(): void {
    if (this.waitingForAccount && this.canSync()) void this.syncQuietly()
  }

  syncQuietly(): Promise<{ added: number }> {
    return this.start(true)
  }

  /** Sync these files (dropped or uploaded): they become the source. */
  syncFiles(files: File[] | LogText[]): Promise<{ added: number }> {
    this.source.useFiles(files)
    return this.start(false)
  }

  private inFlightQuiet = false
  /** A press of Sync waiting for a quiet run to end. */
  private pressed: Promise<{ added: number }> | null = null

  private start(quiet: boolean): Promise<{ added: number }> {
    if (this.inFlight) {
      if (quiet || !this.inFlightQuiet) return this.pressed ?? this.inFlight
      // A press while an automatic sync runs (the one on opening the site, say):
      // that one asks for nothing and shows nothing, so the press gets a real
      // Sync of its own as soon as it ends.
      if (!this.pressed) {
        this.pressed = this.inFlight.then(() => {
          this.pressed = null
          return this.start(false)
        })
        this.set('reading')
      }
      return this.pressed
    }
    this.inFlightQuiet = quiet
    this.inFlight = this.run(quiet)
      // Errors are shown, never thrown: a Sync that broke while parsing or saving ends as "failed", not stuck on its last step.
      .catch((e) => {
        // What was read was never saved: the next automatic sync must read the same log again.
        this.source.forget?.()
        return this.fail('failed', e instanceof Error ? e.message : String(e), quiet)
      })
      .finally(() => {
        this.inFlight = null
      })
    return this.inFlight
  }

  private setDetailed(d: DetailedLogs) {
    if (d === this.detailedLogs) return
    this.detailedLogs = d
    try {
      if (d) localStorage.setItem('acl-detailed-logs', d)
      else localStorage.removeItem('acl-detailed-logs')
    } catch {
      /* fine */
    }
    // No notify here: the Sync's next step (or reset's) tells listeners.
  }

  reset() {
    this.setDetailed(null)
    this.lastSyncedAt = null
    this.lastAdded = 0
    this.problem = null
    this.report = null
    this.syncedFrom = null
    this.allowTip = false
    try {
      localStorage.removeItem(FROM_KEY)
      localStorage.removeItem('acl-last-sync')
    } catch {
      /* fine */
    }
    this.set('idle')
  }

  private async step<T>(phase: SyncPhase, quiet: boolean, work: () => Promise<T>): Promise<T> {
    if (quiet) return work()
    this.set(phase)
    const [r] = await Promise.all([work(), new Promise((res) => setTimeout(res, this.minStepMs))])
    return r
  }

  private fail(problem: SyncProblem, detail = '', quiet = false) {
    if (quiet && (problem === 'needs-permission' || problem === 'denied' || problem === 'no-source')) {
      // Auto-sync stays out of the way; the button explains on the next press.
      this.problem = problem
      this.listeners.notify()
      return { added: 0 }
    }
    this.problem = problem
    this.problemDetail = detail
    this.set('idle')
    return { added: 0 }
  }

  dismissAllowTip() {
    if (!this.allowTip) return
    this.allowTip = false
    this.listeners.notify()
  }

  /** The one-time "Allow on every visit" tip is due: the browser just asked, and it hasn't been shown in this browser. */
  private tipDue(): boolean {
    try {
      if (localStorage.getItem(ALLOW_TIP_KEY)) return false
      localStorage.setItem(ALLOW_TIP_KEY, '1')
    } catch {
      /* shown for this visit */
    }
    return true
  }

  private async run(quiet: boolean): Promise<{ added: number }> {
    if (!quiet) this.allowTip = false
    if (!this.canSync()) {
      // A quiet run (sync on open, the timer, a match ending) before the account is ready (still loading
      // after a refresh, the block check pending, or signed out) is not a failure: it runs once the account is.
      if (quiet) {
        this.waitingForAccount = true
        return { added: 0 }
      }
      return this.fail('failed', 'sign in to your account first', quiet)
    }
    this.waitingForAccount = false
    const read = await this.step('reading', quiet, () => this.source.read({ quiet }))
    if (read.kind === 'unchanged') {
      // The folder answered: whatever stopped the last read is over.
      if (READ_PROBLEMS.includes(this.problem)) {
        this.problem = null
        this.listeners.notify()
      }
      return { added: 0 }
    }
    if (read.kind === 'no-source') return this.fail('no-source', '', quiet)
    if (read.kind === 'needs-permission' || read.kind === 'denied') return this.fail(read.kind, '', quiet)
    if (read.kind === 'stuck' || read.kind === 'no-log') return this.fail(read.kind, '', quiet)
    if (read.kind === 'failed') return this.fail('failed', read.message, quiet)

    if (read.asked) this.allowTip = this.tipDue()
    this.onNewLog?.()

    const parsed = await this.step('parsing', quiet, async () => {
      const logs: ParsedLog[] = []
      for (const f of read.files) logs.push(await parseLogAsync(f.text))
      return { ...mergeLogs(logs), fingerprints: this.fingerprints ? await this.fingerprints(read.files).catch(() => undefined) : undefined }
    })
    // Arena's own line at the top of the newest log is the answer; without it, JSON traffic means on.
    this.setDetailed(parsed.detailedLogs ?? (parsed.detailedLogsEnabled ? 'on' : 'off'))
    if (!parsed.detailedLogsEnabled) return this.fail('no-detailed-logs', '', quiet)

    const result = await this.step('merging', quiet, async () => {
      await this.cards.resolve(cardIds(parsed))
      const data = importParsed(parsed, this.cards)
      // Whose log, from where and when: saved with the games when they go to the player's account.
      const added = this.target.importData({ ...data, sync: { at: new Date().toISOString(), source: SYNC_SOURCE, logsRead: read.files.length, detailedLogsEnabled: parsed.detailedLogsEnabled, playerId: parsed.playerId, playerName: data.playerName, fingerprints: parsed.fingerprints } })
      // Replays go to their own store (this browser), not into the saved games.
      if (this.replays && Object.keys(data.replays).length) await this.replays.putMany(data.replays)
      return { data, added }
    })
    if (!result.data.decks.length && !result.data.matches.length) return this.fail('empty', '', quiet)
    // The browser refused the save (storage full): the games show for this visit, but nothing counts as synced,
    // so the next Sync reads them again (the read mark too: an automatic sync must not find the log "unchanged").
    // Said even to a quiet Sync: games would otherwise vanish on reload.
    if (this.target.saveFailed?.()) {
      this.source.forget?.()
      return this.fail('not-saved', String((this.unsaved += result.added)))
    }
    this.unsaved = 0

    setRealClock(true)
    this.problem = null
    this.lastAdded = result.added
    this.lastSyncedAt = new Date().toISOString()
    this.report = { decks: result.data.decks.length, games: result.data.matches.length, playerName: result.data.playerName, unassigned: result.data.unassigned, linesRead: parsed.linesRead }
    this.syncedFrom = { tag: result.data.playerName, id: parsed.playerId, logs: read.files.length, at: this.lastSyncedAt }
    try {
      localStorage.setItem(FROM_KEY, JSON.stringify(this.syncedFrom))
      localStorage.setItem('acl-last-sync', this.lastSyncedAt)
    } catch {
      /* fine */
    }
    if (quiet && result.added === 0) {
      this.listeners.notify()
      return { added: 0 }
    }
    this.set('saved')
    return { added: result.added }
  }

  private set(phase: SyncPhase) {
    this.phase = phase
    this.listeners.notify()
  }
}

export { AutoSync } from './autoSync'
