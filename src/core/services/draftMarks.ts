import type { PickMarks } from '../draft/draftPicks'
import { Listeners } from './listeners'

/** One draft's marks: picks the player set aside or counted, and the pack size seen at pick 1. */
export interface DraftRecord {
  v: 1
  packSize?: number
  marks: PickMarks
  updatedAt: number
}

/** Set-aside marks per draft, kept in this browser (the pop-up's Your picks view writes them). */
export interface DraftMarksStore {
  get(key: string): DraftRecord | undefined
  /** `null` goes back to the pick's default (deletes the mark). */
  setMark(key: string, index: number, grpId: number, mark: 'count' | 'aside' | null): void
  setPackSize(key: string, size: number): void
  subscribe(fn: () => void): () => void
}

export const DRAFT_MARKS_KEY = 'acl-draft-marks-v1'
export const MAX_DRAFTS = 10

/** Marks in memory (tests and demo data); the 10 most recent drafts. */
export class MemoryDraftMarksStore implements DraftMarksStore {
  protected drafts: Record<string, DraftRecord> = {}
  private listeners = new Listeners()
  protected readonly now: () => number
  constructor(now: () => number = Date.now) {
    this.now = now
  }
  get = (key: string) => this.drafts[key]
  subscribe = (fn: () => void) => this.listeners.subscribe(fn)

  setMark(key: string, index: number, grpId: number, mark: 'count' | 'aside' | null) {
    const rec = this.drafts[key] ?? { v: 1 as const, marks: {}, updatedAt: 0 }
    const marks = { ...rec.marks }
    if (mark) marks[index] = { grpId, mark }
    else delete marks[index]
    this.put(key, { ...rec, marks, updatedAt: this.now() })
  }
  setPackSize(key: string, size: number) {
    const rec = this.drafts[key]
    if (rec?.packSize === size) return
    this.put(key, { ...(rec ?? { v: 1 as const, marks: {} }), packSize: size, updatedAt: this.now() })
  }

  private put(key: string, rec: DraftRecord) {
    const next = { ...this.drafts, [key]: rec }
    const keep = Object.entries(next).sort((a, b) => b[1].updatedAt - a[1].updatedAt).slice(0, MAX_DRAFTS)
    this.drafts = Object.fromEntries(keep)
    this.save()
    this.listeners.notify()
  }
  protected save() {}
}

type KeyValue = Pick<Storage, 'getItem' | 'setItem'>

/** Marks in localStorage (one key, 10 drafts). Storage may be missing or throw; marks then last for the session. */
export class LocalDraftMarksStore extends MemoryDraftMarksStore {
  private readonly storage: KeyValue | undefined
  constructor(storage: KeyValue | undefined = typeof localStorage === 'undefined' ? undefined : localStorage, now: () => number = Date.now) {
    super(now)
    this.storage = storage
    try {
      const raw = storage?.getItem(DRAFT_MARKS_KEY)
      const data = raw ? (JSON.parse(raw) as unknown) : null
      if (data && typeof data === 'object' && !Array.isArray(data)) {
        for (const [k, r] of Object.entries(data as Record<string, DraftRecord>)) if (r && r.v === 1 && typeof r.marks === 'object') this.drafts[k] = r
      }
    } catch {
      /* unreadable: start empty */
    }
  }
  protected save() {
    try {
      this.storage?.setItem(DRAFT_MARKS_KEY, JSON.stringify(this.drafts))
    } catch {
      /* not remembered past this session; fine */
    }
  }
}

/** Demo data uses the memory store and the player's own data the saved one, so the two never mix. */
export class SwitchableDraftMarksStore implements DraftMarksStore {
  private readonly isDemo: () => boolean
  private readonly demo: DraftMarksStore
  private readonly player: DraftMarksStore
  private readonly onSwitch?: (fn: () => void) => () => void
  /** `onSwitch`: subscribes to the demo/player switch so readers refresh when it flips. */
  constructor(isDemo: () => boolean, demo: DraftMarksStore, player: DraftMarksStore, onSwitch?: (fn: () => void) => () => void) {
    this.isDemo = isDemo
    this.demo = demo
    this.player = player
    this.onSwitch = onSwitch
  }
  private get store() {
    return this.isDemo() ? this.demo : this.player
  }
  get = (key: string) => this.store.get(key)
  setMark = (key: string, index: number, grpId: number, mark: 'count' | 'aside' | null) => this.store.setMark(key, index, grpId, mark)
  setPackSize = (key: string, size: number) => this.store.setPackSize(key, size)
  subscribe = (fn: () => void) => {
    const a = this.demo.subscribe(fn)
    const b = this.player.subscribe(fn)
    const c = this.onSwitch?.(fn)
    return () => { a(); b(); c?.() }
  }
}
