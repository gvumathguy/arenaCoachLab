import { Listeners } from './listeners'

/** One log file's text. Player-prev.log comes before Player.log. */
export interface LogText {
  name: string
  text: string
}

export type ReadResult =
  /** `asked`: the browser had to ask for "Allow" first, and the player gave it. */
  | { kind: 'ok'; files: LogText[]; asked?: true }
  | { kind: 'unchanged' }
  | { kind: 'no-source' }
  /** A remembered folder the browser needs one click to read again. */
  | { kind: 'needs-permission' }
  /** The browser blocks the remembered folder (the player answered "Don't allow"): picking it again is the fix. */
  | { kind: 'denied' }
  /** The browser never answered about the remembered folder (see `FolderState`). */
  | { kind: 'stuck' }
  /** The remembered folder has no Player.log (yet, or any more). */
  | { kind: 'no-log' }
  | { kind: 'failed'; message: string }

export type SourceKind = 'none' | 'folder' | 'files'

/** What `LogSource.tail` read. `reset`: this is not a continuation of the last look (the first look, or a fresh log). */
export interface LogTail {
  text: string
  reset: boolean
  /** Asked for with `top`, on a `reset` look: the log's first lines (where Arena says whether Detailed Logs is on). */
  top?: string
}
/**
 * How a reader's last `tail` went: 'ok' (it read, or there was nothing new),
 * or why the log can't be followed. 'static': an uploaded log, which can't grow.
 */
export type TailStatus = 'ok' | 'static' | 'no-source' | 'needs-permission' | 'denied' | 'stuck' | 'no-log' | 'failed'
/** How much of the log's start `top` gives. */
export const TOP_BYTES = 16 * 1024
export interface TailOptions {
  backlog?: number
  restart?: boolean
  /** Also give the log's first lines on a `reset` look. */
  top?: boolean
}
/** How far back the first `tail` reads by default: enough for the game in progress. */
export const TAIL_BACKLOG = 8 * 1024 * 1024
/** `text` from its first line start (the first look began mid-line). */
const fromLineStart = (text: string) => text.slice(text.indexOf('\n') + 1)
/** How much of the log's start is compared between looks, to tell a replaced log that isn't shorter. */
const HEAD_BYTES = 256

/**
 * How the remembered folder is doing. `no-log`: it holds no Player.log (Arena
 * hasn't written one there yet, or it was the wrong folder). `stuck`: Chrome
 * never answered when asked about it (seen on a Mac with the folder in
 * Documents); picking the folder again is the fix.
 */
export type FolderState = 'ok' | 'no-log' | 'stuck'

/** `no-log`: the folder is remembered anyway. `stuck`: picked, but the browser never answered about it. */
export type PickResult = 'ok' | 'cancelled' | 'no-log' | 'unsupported' | 'stuck'

/**
 * Where Sync reads Player.log from. The website can't open a path on disk, so
 * (as in the live app's web build) the player either connects the Arena log
 * folder once (Chromium's File System Access API; remembered across visits),
 * uploads the file, or drops it anywhere on the page.
 */
export interface LogSource {
  kind(): SourceKind
  /** "MTGA folder" / "Player.log (uploaded)". */
  label(): string
  /** The browser can remember a folder (Chrome, Edge, Opera). */
  canPickFolder(): boolean
  /**
   * Asks the player for the folder that holds Player.log. Must run from a click.
   * `startIn`: one of the browser's well-known folders (it can't open a path).
   */
  pickFolder(opts?: { startIn?: 'documents' | 'desktop' | 'downloads' }): Promise<PickResult>
  /** Uses picked or dropped files (only .log files are kept). */
  useFiles(files: File[] | LogText[]): void
  /**
   * Reads the logs. `quiet`: never ask for permission and skip when nothing
   * changed since this `reader` last looked (auto-sync and the overlay each
   * keep their own mark).
   */
  read(opts?: { quiet?: boolean; reader?: string }): Promise<ReadResult>
  /**
   * Forgets that `reader` saw the log as it is now, so its next quiet read
   * reads it again (what was read could not be used: the sync broke after reading).
   */
  forget?(reader?: string): void
  /** Forgets the source. */
  disconnect(): void
  /** False until a remembered folder has been looked up (a real browser only). */
  ready?(): boolean
  /**
   * The text Player.log gained since this `reader` last peeked (null the first
   * time, when nothing changed, or for sources that can't grow). Reads only the
   * new bytes, so it's cheap to call every couple of seconds.
   */
  peek?(reader: string): Promise<string | null>
  /**
   * Follows Player.log for `reader` (the deck tracker): the first look gives the
   * end of the log (at most `backlog`, from the start of a line) with `reset`;
   * later looks give only what Arena added. A fresh log (Arena restarted) is
   * read from its start, with `reset` again; so is a reader more than `backlog`
   * behind (it starts again from the end). `restart`: read the end again now,
   * as on a first look (with a larger `backlog`, to reach further back). null
   * when there is nothing new or the log can't be read now.
   */
  tail?(reader: string, opts?: TailOptions): Promise<LogTail | null>
  /** Why `reader`'s last `tail` gave what it gave ('ok' before any look). */
  tailStatus?(reader: string): TailStatus
  /** Asks the browser for the remembered folder again. Must run from a click. Resolves whether the log may be read now. */
  allow?(): Promise<boolean>
  /** The remembered folder's state; null without a folder. */
  folderState?(): FolderState | null
  /** The remembered folder's own name ("MTGA Logs"); '' without one. */
  folderName?(): string
  /** Looks at the folder again without reading the log or asking for anything; updates `folderState`. */
  check?(): Promise<void>
  subscribe(fn: () => void): () => void
}

const isLog = (name: string) => /\.log$/i.test(name) || /\.txt$/i.test(name)
const order = (a: { name: string }, b: { name: string }) => Number(/prev/i.test(b.name)) - Number(/prev/i.test(a.name))

/** Logs given as text (tests, and the demo "use a sample log" button). */
export class InMemoryLogSource implements LogSource {
  private files: (LogText | File)[] = []
  private readCount = 0
  private lastRead = new Map<string, number>()
  private listeners = new Listeners()
  constructor(files: LogText[] = []) {
    this.files = files
  }
  kind = (): SourceKind => (this.files.length ? 'files' : 'none')
  label = () => this.files.map((f) => f.name).join(', ')
  canPickFolder = () => false
  pickFolder = async (): Promise<PickResult> => 'unsupported'
  useFiles(files: File[] | LogText[]) {
    this.files = [...(files as (LogText | File)[])].filter((f) => isLog(f.name)).sort(order)
    this.readCount++
    this.tails.clear()
    this.listeners.notify()
  }
  async read(opts: { quiet?: boolean; reader?: string } = {}): Promise<ReadResult> {
    if (!this.files.length) return { kind: 'no-source' }
    const who = opts.reader ?? 'sync'
    if (opts.quiet && this.lastRead.get(who) === this.readCount) return { kind: 'unchanged' }
    this.lastRead.set(who, this.readCount)
    const files = await Promise.all(this.files.map(async (f) => ({ name: f.name, text: typeof f.text === 'function' ? await f.text() : f.text })))
    return { kind: 'ok', files }
  }
  forget(reader = 'sync') {
    this.lastRead.delete(reader)
  }
  disconnect() {
    this.files = []
    this.listeners.notify()
  }
  subscribe = (fn: () => void) => this.listeners.subscribe(fn)
  /** Tells listeners the source changed (for test doubles built on this one). */
  protected changed() {
    this.listeners.notify()
  }
  // Tests: a log that grows.
  private grown = ''
  private peeked = new Map<string, number>()
  /** Adds text to the end of Player.log (as Arena writing), for tests. */
  append(text: string) {
    const last = this.files[this.files.length - 1] as LogText | undefined
    if (last && typeof last.text === 'string') this.files[this.files.length - 1] = { ...last, text: last.text + text }
    else this.files.push({ name: 'Player.log', text })
    this.grown += text
    this.readCount++
  }
  async peek(reader: string) {
    const at = this.peeked.get(reader)
    this.peeked.set(reader, this.grown.length)
    if (at == null || at === this.grown.length) return null
    return this.grown.slice(at)
  }
  /** Where each reader's `tail` is in Player.log (cleared when the files are replaced). */
  private tails = new Map<string, number>()
  async tail(reader: string, opts: TailOptions = {}): Promise<LogTail | null> {
    const last = this.files[this.files.length - 1] as LogText | undefined
    if (!last || typeof last.text !== 'string') return null
    const text = last.text
    const backlog = opts.backlog ?? TAIL_BACKLOG
    const at = opts.restart ? undefined : this.tails.get(reader)
    this.tails.set(reader, text.length)
    if (at != null && at <= text.length && text.length - at <= backlog) return at === text.length ? null : { text: text.slice(at), reset: false }
    const from = Math.max(0, text.length - backlog)
    return { text: from > 0 ? fromLineStart(text.slice(from)) : text, reset: true, ...(opts.top ? { top: text.slice(0, TOP_BYTES) } : {}) }
  }
  tailStatus(_reader: string): TailStatus {
    return this.files.length ? 'ok' : 'no-source'
  }
  allow?: () => Promise<boolean>
}

// ---- Browser ---------------------------------------------------------------

interface FsHandle {
  kind: 'file' | 'directory'
  name: string
  queryPermission?(o: { mode: 'read' }): Promise<PermissionState>
  requestPermission?(o: { mode: 'read' }): Promise<PermissionState>
}
interface DirHandle extends FsHandle {
  getFileHandle(name: string): Promise<FsHandle & { getFile(): Promise<File> }>
  getDirectoryHandle?(name: string): Promise<DirHandle>
}
type PickerWindow = Window & { showDirectoryPicker?: (o?: { id?: string; mode?: 'read'; startIn?: string }) => Promise<DirHandle> }

/** The folders under a near-miss pick that may hold Player.log (Windows: LocalLow › Wizards Of The Coast › MTGA). */
const DOWN = [[], ['MTGA'], ['Wizards Of The Coast', 'MTGA'], ['LocalLow', 'Wizards Of The Coast', 'MTGA'], ['AppData', 'LocalLow', 'Wizards Of The Coast', 'MTGA'], ['MTGA Logs']]

/**
 * The folder that holds Player.log: the one picked, or the MTGA folder inside
 * it when the player stopped a level or two short (LocalLow, Wizards Of The Coast).
 */
export async function findLogFolder<D extends { getFileHandle(n: string): Promise<unknown>; getDirectoryHandle?(n: string): Promise<D> }>(picked: D): Promise<D | null> {
  for (const path of DOWN) {
    try {
      let d = picked
      for (const name of path) {
        if (!d.getDirectoryHandle) throw new Error('no subfolders')
        d = await d.getDirectoryHandle(name)
      }
      await d.getFileHandle('Player.log')
      return d
    } catch {
      /* not here */
    }
  }
  return null
}

export type LogOs = 'windows' | 'mac' | 'other'
/** The computer's OS, for the folder guide. */
export function detectOs(nav: { platform?: string; userAgent?: string; userAgentData?: { platform?: string } } | undefined = typeof navigator !== 'undefined' ? (navigator as Navigator & { userAgentData?: { platform?: string } }) : undefined): LogOs {
  const p = `${nav?.userAgentData?.platform ?? ''} ${nav?.platform ?? ''} ${nav?.userAgent ?? ''}`
  if (/win/i.test(p)) return 'windows'
  if (/mac/i.test(p)) return 'mac'
  return 'other'
}

const DB = 'acl-log-folder'
function idb<T>(fn: (store: IDBObjectStore) => IDBRequest<T>, mode: IDBTransactionMode): Promise<T | undefined> {
  return new Promise((resolve) => {
    try {
      const open = indexedDB.open(DB, 1)
      open.onupgradeneeded = () => open.result.createObjectStore('h')
      open.onerror = () => resolve(undefined)
      open.onsuccess = () => {
        try {
          const req = fn(open.result.transaction('h', mode).objectStore('h'))
          req.onsuccess = () => resolve(req.result)
          req.onerror = () => resolve(undefined)
        } catch {
          resolve(undefined)
        }
      }
    } catch {
      resolve(undefined)
    }
  })
}

/** How long Chrome gets to answer about a remembered folder before it counts as stuck (the live app's timeouts). */
export const STUCK_MS = 4000
/** The same for finding and opening the log files. */
export const FILES_MS = 10_000

const STUCK = Symbol('stuck')
/**
 * `p`, or STUCK when it hasn't settled after `ms`. Chrome can leave every call
 * on a remembered folder pending forever; the app then explains and offers a
 * fix instead of waiting silently.
 */
function within<T>(p: Promise<T> | T, ms: number): Promise<T | typeof STUCK> {
  return new Promise((resolve, reject) => {
    const t = setTimeout(() => resolve(STUCK), ms)
    Promise.resolve(p).then(
      (v) => {
        clearTimeout(t)
        resolve(v)
      },
      (e) => {
        clearTimeout(t)
        reject(e)
      },
    )
  })
}

const LOGS = ['Player-prev.log', 'Player.log']
/** The log files in `dir`, oldest first; null without a Player.log. */
async function filesIn(dir: DirHandle): Promise<File[] | null> {
  const out: File[] = []
  for (const name of LOGS) {
    try {
      out.push(await (await dir.getFileHandle(name)).getFile())
    } catch {
      /* not there */
    }
  }
  return out.some((f) => f.name === 'Player.log') ? out : null
}

/** Folder (remembered in IndexedDB) or uploaded/dropped files, in a real browser. */
export class BrowserLogSource implements LogSource {
  private folder: DirHandle | null = null
  private files: File[] = []
  private seen = new Map<string, string>()
  private listeners = new Listeners()
  private loaded = false
  private state: FolderState = 'ok'
  private readonly stuckMs: number
  private readonly filesMs: number

  constructor(opts: { stuckMs?: number; filesMs?: number } = {}) {
    this.stuckMs = opts.stuckMs ?? STUCK_MS
    this.filesMs = opts.filesMs ?? FILES_MS
    void idb<DirHandle>((s) => s.get('folder') as IDBRequest<DirHandle>, 'readonly').then((h) => {
      this.loaded = true
      if (h && !this.folder && !this.files.length) {
        this.folder = h
        // Says at once when the folder has lost its Player.log (no read, never asks).
        void this.check()
      }
      this.listeners.notify()
    })
  }

  ready = () => this.loaded
  private sizes = new Map<string, number>()

  folderState = (): FolderState | null => (this.folder ? this.state : null)
  folderName = () => this.folder?.name ?? ''

  private setState(s: FolderState) {
    if (s === this.state) return
    this.state = s
    this.listeners.notify()
  }

  /**
   * 'granted' | 'prompt' | 'denied', or STUCK when the browser never answers
   * (then no prompt is tried: it would hang too). Any answer means the folder
   * isn't stuck any more, whatever the answer is.
   */
  private async permission(h: DirHandle) {
    const perm = await within(h.queryPermission?.({ mode: 'read' }) ?? 'granted', this.stuckMs)
    if (this.folder !== h) return perm
    if (perm === STUCK) this.setState('stuck')
    else if (this.state === 'stuck') this.setState('ok')
    return perm
  }

  /** Goes up whenever a lookup is given up or the source changes: a lookup that answers late must change nothing. */
  private gen = 0

  /**
   * The log files of the remembered folder. When Player.log isn't in it (it
   * was remembered before Arena wrote a log, or is the parent of the log
   * folder), looks below and remembers the folder that has it.
   */
  private async logFiles(gen: number): Promise<File[] | null> {
    const dir = this.folder
    if (!dir) return null
    const here = await filesIn(dir)
    if (here) return here
    const below = await findLogFolder(dir)
    if (!below || below === dir) return null
    const files = await filesIn(below)
    // Not when the wait was given up (the folder counts as stuck), or the player picked something else meanwhile.
    if (!files || this.gen !== gen || this.folder !== dir) return null
    this.folder = below
    void idb((s) => s.put(below, 'folder'), 'readwrite')
    this.listeners.notify()
    return files
  }

  /** Finds the files and sets the folder's state; 'stuck' or 'no-log' when it can't. */
  private async locate(): Promise<File[] | 'stuck' | 'no-log'> {
    const gen = this.gen
    const found = await within(this.logFiles(gen), this.filesMs)
    // The source changed while looking (another folder, uploaded files): this answer is about the old one.
    if (this.gen !== gen) return found === STUCK ? 'stuck' : (found ?? 'no-log')
    if (found === STUCK) {
      this.gen++
      this.setState('stuck')
      return 'stuck'
    }
    this.setState(found ? 'ok' : 'no-log')
    return found ?? 'no-log'
  }

  private checking: Promise<void> | null = null
  /** Looks at the folder again (no read, never asks). Looks asked for while one is under way share it. */
  check(): Promise<void> {
    this.checking ??= this.look().finally(() => {
      this.checking = null
    })
    return this.checking
  }

  private async look(): Promise<void> {
    const h = this.folder
    if (!h) return
    try {
      // Not allowed to look yet: nothing more to say until the player presses Sync.
      if ((await this.permission(h)) !== 'granted') return
      await this.locate()
    } catch {
      /* the next look tries again */
    }
  }

  /** Player.log as it is now, without asking for anything; null when it can't be read (the folder's state says why). */
  private async playerLog(): Promise<File | null> {
    const f = await this.playerLogOrWhy()
    return typeof f === 'string' ? null : f
  }

  /** Player.log as it is now, without asking for anything, or why it can't be read. */
  private async playerLogOrWhy(): Promise<File | Exclude<TailStatus, 'ok'>> {
    if (!this.folder) return this.files.length ? 'static' : 'no-source'
    // A stuck folder is left alone here (every look would hang); a check, a quiet Sync or picking again clears it.
    if (this.state === 'stuck') return 'stuck'
    const h = this.folder
    try {
      const perm = await this.permission(h)
      if (perm === STUCK) return 'stuck'
      if (perm !== 'granted') return perm === 'denied' ? 'denied' : 'needs-permission'
      const f = await within(h.getFileHandle('Player.log').then((fh) => fh.getFile()), this.filesMs)
      if (f === STUCK) {
        this.setState('stuck')
        return 'stuck'
      }
      this.setState('ok')
      return f
    } catch (e) {
      await this.gone(e)
      return this.whyNot(e)
    }
  }

  /** What an error on the folder means for a reader. */
  private whyNot(e: unknown): Exclude<TailStatus, 'ok'> {
    const name = (e as { name?: string } | null)?.name
    if (this.state === 'stuck') return 'stuck'
    if (name === 'NotFoundError' || this.state === 'no-log') return 'no-log'
    return name === 'NotAllowedError' || name === 'SecurityError' ? 'needs-permission' : 'failed'
  }

  private tailWhy = new Map<string, TailStatus>()
  tailStatus = (reader: string): TailStatus => this.tailWhy.get(reader) ?? (this.folder ? 'ok' : this.files.length ? 'static' : 'no-source')

  /** Asks the browser for the remembered folder again (from a click), then looks at it. */
  async allow(): Promise<boolean> {
    const h = this.folder
    if (!h) return false
    try {
      const perm = (await within(h.requestPermission?.({ mode: 'read' }) ?? 'granted', FILES_MS * 6)) as PermissionState | typeof STUCK
      if (perm !== 'granted' || this.folder !== h) return false
      if (this.state === 'stuck') this.setState('ok')
      await this.check()
      this.listeners.notify()
      return true
    } catch {
      return false
    }
  }

  /** Player.log has gone: look properly once (it may be one folder down), then say so. */
  private async gone(e: unknown) {
    if ((e as { name?: string } | null)?.name === 'NotFoundError' && this.state === 'ok') await this.check()
  }

  /** Still the source a read began on: after a folder change or a disconnect, what was read is about another log. */
  private same(gen: number, folder: DirHandle | null) {
    return this.gen === gen && this.folder === folder
  }

  async peek(reader: string): Promise<string | null> {
    const gen = this.gen
    const folder = this.folder
    const f = await this.playerLog()
    if (!f || !this.same(gen, folder)) return null
    try {
      const at = this.sizes.get(reader)
      this.sizes.set(reader, f.size)
      // First look, or Arena started a fresh log: just remember where it ends.
      if (at == null || f.size < at || f.size === at) return null
      const text = await f.slice(at, f.size).text()
      return this.same(gen, folder) ? text : null
    } catch (e) {
      if (this.same(gen, folder)) await this.gone(e)
      return null
    }
  }

  /** Where each reader's `tail` is: the byte it has read to, the log's first bytes then, and its decoder (a character can be cut between two reads). */
  private tails = new Map<string, { at: number; head: Uint8Array; decoder: TextDecoder }>()

  /** Bytes `from`–`to` of `f`, or STUCK when the browser doesn't answer in time. */
  private range(f: File, from: number, to: number) {
    return within(f.slice(from, to).arrayBuffer(), this.filesMs)
  }

  async tail(reader: string, opts: TailOptions = {}): Promise<LogTail | null> {
    // The source as it is before the first wait: a read that ends on another folder (or none) is dropped whole.
    const gen = this.gen
    const folder = this.folder
    const f = await this.playerLogOrWhy()
    if (!this.same(gen, folder)) return null
    if (typeof f === 'string') {
      this.tailWhy.set(reader, f)
      return null
    }
    this.tailWhy.set(reader, 'ok')
    try {
      const backlog = opts.backlog ?? TAIL_BACKLOG
      const mark = opts.restart ? undefined : this.tails.get(reader)
      if (mark && mark.at === f.size) return null
      const stuck = () => {
        // Nothing moves: the next look reads the same bytes.
        if (this.same(gen, folder)) {
          this.setState('stuck')
          this.tailWhy.set(reader, 'stuck')
        }
        return null
      }
      const headBytes = await this.range(f, 0, Math.min(HEAD_BYTES, f.size))
      if (headBytes === STUCK) return stuck()
      const head = new Uint8Array(headBytes)
      // The log still begins as it did (compared as bytes, over what there was of it then).
      const sameStart = (was: Uint8Array) => was.length <= head.length && was.every((b, i) => head[i] === b)
      // Carries on only from the same log (not shorter, the same first bytes) and when not too far behind.
      const carryOn = !!mark && f.size > mark.at && f.size - mark.at <= backlog && sameStart(mark.head)
      const from = carryOn ? mark.at : Math.max(0, f.size - backlog)
      const bytes = await this.range(f, from, f.size)
      if (bytes === STUCK) return stuck()
      if (!this.same(gen, folder)) return null
      if (carryOn) {
        const text = mark.decoder.decode(bytes, { stream: true })
        mark.at = f.size
        mark.head = head
        return text ? { text, reset: false } : null
      }
      // The first look, a fresh log (Arena restarted) or too far behind: its end, from a line start.
      const decoder = new TextDecoder()
      const text = decoder.decode(bytes, { stream: true })
      let top: string | undefined
      if (opts.top) {
        if (from === 0) top = text.slice(0, TOP_BYTES)
        else {
          const first = await this.range(f, 0, Math.min(TOP_BYTES, f.size))
          if (first === STUCK) return stuck()
          if (!this.same(gen, folder)) return null
          top = new TextDecoder().decode(first)
        }
      }
      this.tails.set(reader, { at: f.size, head, decoder })
      return { text: from > 0 ? fromLineStart(text) : text, reset: true, ...(top != null ? { top } : {}) }
    } catch (e) {
      if (this.same(gen, folder)) {
        await this.gone(e)
        this.tailWhy.set(reader, this.whyNot(e))
      }
      return null
    }
  }

  kind = (): SourceKind => (this.folder ? 'folder' : this.files.length ? 'files' : 'none')
  label = () => (this.folder ? `${this.folder.name} folder` : this.files.map((f) => f.name).join(', '))
  canPickFolder = () => typeof window !== 'undefined' && typeof (window as PickerWindow).showDirectoryPicker === 'function'

  async pickFolder(opts: { startIn?: 'documents' | 'desktop' | 'downloads' } = {}): Promise<PickResult> {
    const w = window as PickerWindow
    if (!w.showDirectoryPicker) return 'unsupported'
    let picked: DirHandle
    try {
      // The id makes the picker reopen where the player last picked.
      picked = await w.showDirectoryPicker({ id: 'mtga-logs', mode: 'read', ...(opts.startIn ? { startIn: opts.startIn } : {}) })
    } catch {
      return 'cancelled'
    }
    const found = await within(findLogFolder(picked), this.filesMs)
    // The browser never answered about the folder just picked: nothing is remembered.
    if (found === STUCK) return 'stuck'
    // No Player.log yet (Arena hasn't run since the folder was made): remember
    // the folder anyway, so auto-sync picks the log up once Arena writes it.
    const h = found ?? picked
    this.folder = h
    this.files = []
    this.seen.clear()
    this.gen++
    this.sizes.clear()
    this.tails.clear()
    this.tailWhy.clear()
    this.state = found ? 'ok' : 'no-log'
    await idb((s) => s.put(h, 'folder'), 'readwrite')
    this.listeners.notify()
    return found ? 'ok' : 'no-log'
  }

  useFiles(files: File[] | LogText[]) {
    const fs = (files as File[]).filter((f) => isLog(f.name) && typeof (f as File).text === 'function')
    if (!fs.length) return
    this.files = fs.sort(order)
    this.folder = null
    this.state = 'ok'
    this.seen.clear()
    this.gen++
    this.tails.clear()
    this.tailWhy.clear()
    void idb((s) => s.delete('folder'), 'readwrite')
    this.listeners.notify()
  }

  async read(opts: { quiet?: boolean; reader?: string } = {}): Promise<ReadResult> {
    const who = opts.reader ?? 'sync'
    try {
      let files: File[]
      let asked = false
      if (this.folder) {
        const h = this.folder
        // Asked afresh on every read, a stuck folder included: Chrome may answer
        // again (and want "Allow"), which only a press of Sync can give.
        let perm = await this.permission(h)
        if (perm === STUCK) return { kind: 'stuck' }
        if (perm !== 'granted') {
          // Blocked is not "needs one click": asking again changes nothing, picking the folder does.
          if (opts.quiet) return { kind: perm === 'denied' ? 'denied' : 'needs-permission' }
          perm = (await h.requestPermission?.({ mode: 'read' })) ?? 'denied'
          if (perm !== 'granted') return { kind: perm === 'denied' ? 'denied' : 'needs-permission' }
          asked = true
        }
        const found = await this.locate()
        if (found === 'stuck' || found === 'no-log') return { kind: found }
        files = found
      } else if (this.files.length) {
        files = this.files
      } else {
        return { kind: 'no-source' }
      }
      const stamp = files.map((f) => `${f.name}:${f.size}:${f.lastModified}`).join('|')
      if (opts.quiet && stamp === this.seen.get(who)) return { kind: 'unchanged' }
      const texts = await Promise.all(files.map(async (f) => ({ name: f.name, text: await f.text() })))
      this.seen.set(who, stamp)
      return asked ? { kind: 'ok', files: texts, asked: true } : { kind: 'ok', files: texts }
    } catch (e) {
      return { kind: 'failed', message: e instanceof Error ? e.message : 'The log could not be read.' }
    }
  }

  forget(reader = 'sync') {
    this.seen.delete(reader)
  }

  disconnect() {
    this.folder = null
    this.files = []
    this.state = 'ok'
    this.seen.clear()
    this.gen++
    this.sizes.clear()
    this.tails.clear()
    this.tailWhy.clear()
    void idb((s) => s.delete('folder'), 'readwrite')
    this.listeners.notify()
  }

  subscribe = (fn: () => void) => this.listeners.subscribe(fn)
}

/** Where Arena writes Player.log, per OS (Detailed Logs must be on). */
export const LOG_PATHS = {
  windows: '%USERPROFILE%\\AppData\\LocalLow\\Wizards Of The Coast\\MTGA',
  mac: '~/Library/Logs/Wizards Of The Coast/MTGA',
  /** Mac: Chrome blocks ~/Library, so auto-sync needs Arena to write its log here (launch option below). */
  macConnect: '~/Documents/MTGA Logs',
  macLogFileOption: '-logFile "/Users/YOUR-NAME/Documents/MTGA Logs/Player.log"',
} as const

export const LOG_LOCATIONS = [
  { os: 'Windows', path: LOG_PATHS.windows, hint: 'AppData is hidden: paste the path into the folder picker’s address bar.' },
  { os: 'macOS', path: LOG_PATHS.mac, hint: 'Chrome can’t open folders in Library: upload the file (⌘⇧G in the upload window, paste the path), or move the log with Arena’s -logFile launch option.' },
] as const
