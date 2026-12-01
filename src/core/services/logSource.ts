import { Listeners } from './listeners'

/** One log file's text. Player-prev.log comes before Player.log. */
export interface LogText {
  name: string
  text: string
}

export type ReadResult =
  | { kind: 'ok'; files: LogText[] }
  | { kind: 'unchanged' }
  | { kind: 'no-source' }
  /** A remembered folder the browser needs one click to read again. */
  | { kind: 'needs-permission' }
  | { kind: 'failed'; message: string }

export type SourceKind = 'none' | 'folder' | 'files'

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
  pickFolder(opts?: { startIn?: 'documents' | 'desktop' | 'downloads' }): Promise<'ok' | 'cancelled' | 'no-log' | 'unsupported'>
  /** Uses picked or dropped files (only .log files are kept). */
  useFiles(files: File[] | LogText[]): void
  /**
   * Reads the logs. `quiet`: never ask for permission and skip when nothing
   * changed since this `reader` last looked (auto-sync and the overlay each
   * keep their own mark).
   */
  read(opts?: { quiet?: boolean; reader?: string }): Promise<ReadResult>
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
  pickFolder = async (): Promise<'ok' | 'cancelled' | 'no-log' | 'unsupported'> => 'unsupported'
  useFiles(files: File[] | LogText[]) {
    this.files = [...(files as (LogText | File)[])].filter((f) => isLog(f.name)).sort(order)
    this.readCount++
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
  disconnect() {
    this.files = []
    this.listeners.notify()
  }
  subscribe = (fn: () => void) => this.listeners.subscribe(fn)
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

/** Folder (remembered in IndexedDB) or uploaded/dropped files, in a real browser. */
export class BrowserLogSource implements LogSource {
  private folder: DirHandle | null = null
  private files: File[] = []
  private seen = new Map<string, string>()
  private listeners = new Listeners()
  private loaded = false

  constructor() {
    void idb<DirHandle>((s) => s.get('folder') as IDBRequest<DirHandle>, 'readonly').then((h) => {
      this.loaded = true
      if (h && !this.files.length) this.folder = h
      this.listeners.notify()
    })
  }

  ready = () => this.loaded
  private sizes = new Map<string, number>()

  async peek(reader: string): Promise<string | null> {
    if (!this.folder) return null
    try {
      if ((await this.folder.queryPermission?.({ mode: 'read' })) === 'prompt') return null
      const f = await (await this.folder.getFileHandle('Player.log')).getFile()
      const at = this.sizes.get(reader)
      this.sizes.set(reader, f.size)
      // First look, or Arena started a fresh log: just remember where it ends.
      if (at == null || f.size < at || f.size === at) return null
      return await f.slice(at, f.size).text()
    } catch {
      return null
    }
  }

  kind = (): SourceKind => (this.folder ? 'folder' : this.files.length ? 'files' : 'none')
  label = () => (this.folder ? `${this.folder.name} folder` : this.files.map((f) => f.name).join(', '))
  canPickFolder = () => typeof window !== 'undefined' && typeof (window as PickerWindow).showDirectoryPicker === 'function'

  async pickFolder(opts: { startIn?: 'documents' | 'desktop' | 'downloads' } = {}): Promise<'ok' | 'cancelled' | 'no-log' | 'unsupported'> {
    const w = window as PickerWindow
    if (!w.showDirectoryPicker) return 'unsupported'
    let picked: DirHandle
    try {
      // The id makes the picker reopen where the player last picked.
      picked = await w.showDirectoryPicker({ id: 'mtga-logs', mode: 'read', ...(opts.startIn ? { startIn: opts.startIn } : {}) })
    } catch {
      return 'cancelled'
    }
    const h = await findLogFolder(picked)
    if (!h) return 'no-log'
    this.folder = h
    this.files = []
    this.seen.clear()
    await idb((s) => s.put(h, 'folder'), 'readwrite')
    this.listeners.notify()
    return 'ok'
  }

  useFiles(files: File[] | LogText[]) {
    const fs = (files as File[]).filter((f) => isLog(f.name) && typeof (f as File).text === 'function')
    if (!fs.length) return
    this.files = fs.sort(order)
    this.folder = null
    this.seen.clear()
    void idb((s) => s.delete('folder'), 'readwrite')
    this.listeners.notify()
  }

  async read(opts: { quiet?: boolean; reader?: string } = {}): Promise<ReadResult> {
    const who = opts.reader ?? 'sync'
    try {
      let files: File[]
      if (this.folder) {
        const h = this.folder
        let perm = (await h.queryPermission?.({ mode: 'read' })) ?? 'granted'
        if (perm !== 'granted') {
          if (opts.quiet) return { kind: 'needs-permission' }
          perm = (await h.requestPermission?.({ mode: 'read' })) ?? 'denied'
          if (perm !== 'granted') return { kind: 'needs-permission' }
        }
        files = []
        for (const name of ['Player-prev.log', 'Player.log']) {
          try {
            files.push(await (await h.getFileHandle(name)).getFile())
          } catch {
            /* no Player-prev.log yet */
          }
        }
        if (!files.length) return { kind: 'failed', message: 'Player.log is not in that folder any more.' }
      } else if (this.files.length) {
        files = this.files
      } else {
        return { kind: 'no-source' }
      }
      const stamp = files.map((f) => `${f.name}:${f.size}:${f.lastModified}`).join('|')
      if (opts.quiet && stamp === this.seen.get(who)) return { kind: 'unchanged' }
      const texts = await Promise.all(files.map(async (f) => ({ name: f.name, text: await f.text() })))
      this.seen.set(who, stamp)
      return { kind: 'ok', files: texts }
    } catch (e) {
      return { kind: 'failed', message: e instanceof Error ? e.message : 'The log could not be read.' }
    }
  }

  disconnect() {
    this.folder = null
    this.files = []
    this.seen.clear()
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
