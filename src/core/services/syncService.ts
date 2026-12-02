import { NOW } from '../clock'
import type { MatchResult } from '../models'
import type { DeckRepository } from './deckRepository'
import { Listeners } from './listeners'

export type SyncPhase = 'idle' | 'reading' | 'parsing' | 'merging' | 'saved'

export interface SyncService {
  readonly phase: SyncPhase
  readonly lastSyncedAt: string | null
  readonly lastAdded: number
  /** Runs a sync. While one is running, returns the same promise. */
  sync(): Promise<{ added: number }>
  /** Back to "never synced" (Settings → Reset). */
  reset(): void
  /** Real Sync only: why the last Sync saved nothing, and what it found. */
  problem?: import('./logSyncService').SyncProblem | null
  problemDetail?: string
  report?: import('./logSyncService').SyncReport | null
  /** Real Sync only: Arena's Detailed Logs setting from the newest log. */
  detailedLogs?: import('./logSyncService').DetailedLogs
  /** Real Sync only: whose Arena account the last log read belongs to. */
  syncedFrom?: import('./logSyncService').SyncedFrom | null
  /** Real Sync only: the one-time "Allow on every visit" tip is due. */
  allowTip?: boolean
  /** Real Sync only: the player closed that tip. */
  dismissAllowTip?(): void
  /** Real Sync only: sync dropped or uploaded files. */
  syncFiles?(files: File[] | import('./logSource').LogText[]): Promise<{ added: number }>
  subscribe(fn: () => void): () => void
}

const STEPS: SyncPhase[] = ['reading', 'parsing', 'merging']
const wait = (ms: number) => new Promise<void>((r) => setTimeout(r, ms))

/** Pretends to read Player.log: steps through phases, then merges `newMatches` into the repo. */
export class FakeSyncService implements SyncService {
  phase: SyncPhase = 'idle'
  lastSyncedAt: string | null = null
  lastAdded = 0
  private inFlight: Promise<{ added: number }> | null = null
  private listeners = new Listeners()
  private readonly stepMs: number
  private readonly repo: DeckRepository
  private readonly newMatches: MatchResult[]

  constructor(repo: DeckRepository, newMatches: MatchResult[], opts: { stepMs?: number } = {}) {
    this.repo = repo
    this.newMatches = newMatches
    this.stepMs = opts.stepMs ?? 700
  }

  subscribe = (fn: () => void) => this.listeners.subscribe(fn)

  sync(): Promise<{ added: number }> {
    if (this.inFlight) return this.inFlight
    this.inFlight = this.run().finally(() => {
      this.inFlight = null
    })
    return this.inFlight
  }

  reset() {
    this.lastSyncedAt = null
    this.lastAdded = 0
    this.set('idle')
  }

  private async run(): Promise<{ added: number }> {
    for (const step of STEPS) {
      this.set(step)
      await wait(this.stepMs)
    }
    const known = new Set(this.repo.allMatches().map((m) => m.id))
    const fresh = this.newMatches.filter((m) => !known.has(m.id))
    this.repo.addMatches(fresh)
    this.lastAdded = fresh.length
    this.lastSyncedAt = NOW
    this.set('saved')
    return { added: fresh.length }
  }

  private set(phase: SyncPhase) {
    this.phase = phase
    this.listeners.notify()
  }
}
