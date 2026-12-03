import type { OverlayDraftSummary } from '../draft/overlayUsage'
import { Listeners } from './listeners'

/**
 * The overlay's usage, kept in this browser (the live app saves one summary
 * per draft to the account; the Lab has no backend yet): the drafts finished
 * with the overlay and the pop-up opens since the last one.
 */
export interface OverlayUsageStore {
  drafts(): OverlayDraftSummary[]
  has(id: string): boolean
  /** Pop-up opens not saved with a draft yet. */
  pendingOpens(): number
  /** The pop-up was opened. */
  opened(): void
  /** Saves a finished draft (the same id replaces it) and takes the pending opens with it. */
  save(summary: OverlayDraftSummary): void
  version(): number
  subscribe(fn: () => void): () => void
}

export const OVERLAY_USAGE_KEY = 'acl-overlay-usage-v1'
export const MAX_SUMMARIES = 200

export class MemoryOverlayUsageStore implements OverlayUsageStore {
  protected list: OverlayDraftSummary[] = []
  protected opens = 0
  private listeners = new Listeners()
  private v = 0
  drafts = () => this.list
  has = (id: string) => this.list.some((d) => d.id === id)
  pendingOpens = () => this.opens
  version = () => this.v
  subscribe = (fn: () => void) => this.listeners.subscribe(fn)
  opened() {
    this.opens++
    this.changed()
  }
  save(summary: OverlayDraftSummary) {
    this.list = [...this.list.filter((d) => d.id !== summary.id), summary].slice(-MAX_SUMMARIES)
    this.opens = 0
    this.changed()
  }
  private changed() {
    this.v++
    this.persist()
    this.listeners.notify()
  }
  protected persist() {}
}

type KeyValue = Pick<Storage, 'getItem' | 'setItem'>

/** In localStorage (one key). Storage may be missing or throw; the usage then lasts for the session. */
export class LocalOverlayUsageStore extends MemoryOverlayUsageStore {
  private readonly storage: KeyValue | undefined
  constructor(storage: KeyValue | undefined = typeof localStorage === 'undefined' ? undefined : localStorage) {
    super()
    this.storage = storage
    try {
      const data = JSON.parse(storage?.getItem(OVERLAY_USAGE_KEY) ?? 'null') as { v?: number; opens?: unknown; drafts?: unknown } | null
      if (data?.v === 1) {
        if (typeof data.opens === 'number' && data.opens >= 0) this.opens = Math.floor(data.opens)
        if (Array.isArray(data.drafts)) this.list = (data.drafts as OverlayDraftSummary[]).filter((d) => d && d.v === 1 && typeof d.id === 'string' && typeof d.completedAt === 'string' && !Number.isNaN(Date.parse(d.completedAt)))
      }
    } catch {
      /* unreadable: start empty */
    }
  }
  protected persist() {
    try {
      this.storage?.setItem(OVERLAY_USAGE_KEY, JSON.stringify({ v: 1, opens: this.opens, drafts: this.list }))
    } catch {
      /* not remembered past this session; fine */
    }
  }
}
