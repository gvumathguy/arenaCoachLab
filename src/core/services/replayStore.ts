import type { GameReplay } from '../log/gameLog'

/**
 * Turn-by-turn replays, kept apart from the games because they're bigger
 * (about 5–20 KB a game). In the app they live in this browser's IndexedDB,
 * never sent anywhere; the newest `MAX_REPLAYS` are kept.
 */
export interface ReplayStore {
  get(gameId: string): Promise<GameReplay | undefined>
  putMany(replays: Record<string, GameReplay>): Promise<void>
  clear(): Promise<void>
}

export const MAX_REPLAYS = 2000

type Entry = { replay: GameReplay; at: number }

/** Tests, and the fallback when IndexedDB is unavailable (kept for this visit). */
export class MemoryReplayStore implements ReplayStore {
  private items = new Map<string, Entry>()
  private readonly max: number
  constructor(initial: Record<string, GameReplay> = {}, max = MAX_REPLAYS) {
    this.max = max
    for (const [k, v] of Object.entries(initial)) this.items.set(k, { replay: v, at: 0 })
  }
  async get(id: string) {
    return this.items.get(id)?.replay
  }
  async putMany(r: Record<string, GameReplay>) {
    const now = Date.now()
    for (const [k, v] of Object.entries(r)) this.items.set(k, { replay: v, at: now })
    if (this.items.size > this.max) {
      const old = [...this.items].sort((a, b) => a[1].at - b[1].at).slice(0, this.items.size - this.max)
      for (const [k] of old) this.items.delete(k)
    }
  }
  async clear() {
    this.items.clear()
  }
}

const DB = 'acl-replays'
const STORE = 'r'

/** IndexedDB in this browser; falls back to memory if the browser refuses it. */
export class IdbReplayStore implements ReplayStore {
  private fallback = new MemoryReplayStore()
  private db: Promise<IDBDatabase | null>
  constructor() {
    this.db = new Promise((resolve) => {
      try {
        const open = indexedDB.open(DB, 1)
        open.onupgradeneeded = () => open.result.createObjectStore(STORE).createIndex('at', 'at')
        open.onsuccess = () => resolve(open.result)
        open.onerror = () => resolve(null)
      } catch {
        resolve(null)
      }
    })
  }
  private async tx<T>(mode: IDBTransactionMode, fn: (s: IDBObjectStore) => IDBRequest<T> | void): Promise<T | undefined> {
    const db = await this.db
    if (!db) return undefined
    return new Promise((resolve) => {
      try {
        const t = db.transaction(STORE, mode)
        const req = fn(t.objectStore(STORE))
        t.oncomplete = () => resolve(req ? req.result : undefined)
        t.onerror = () => resolve(undefined)
      } catch {
        resolve(undefined)
      }
    })
  }
  async get(id: string) {
    if (!(await this.db)) return this.fallback.get(id)
    return ((await this.tx('readonly', (s) => s.get(id))) as Entry | undefined)?.replay
  }
  async putMany(r: Record<string, GameReplay>) {
    if (!(await this.db)) return this.fallback.putMany(r)
    const at = Date.now()
    await this.tx('readwrite', (s) => {
      for (const [k, v] of Object.entries(r)) s.put({ replay: v, at } satisfies Entry, k)
    })
    // Keep the newest MAX_REPLAYS.
    const n = (await this.tx('readonly', (s) => s.count())) ?? 0
    if (n > MAX_REPLAYS) {
      await this.tx('readwrite', (s) => {
        let left = n - MAX_REPLAYS
        const cur = s.index('at').openCursor()
        cur.onsuccess = () => {
          const c = cur.result
          if (!c || left-- <= 0) return
          c.delete()
          c.continue()
        }
      })
    }
  }
  async clear() {
    if (!(await this.db)) return this.fallback.clear()
    await this.tx('readwrite', (s) => s.clear())
  }
}
