import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { BrowserLogSource } from './logSource'

// ---- Fakes for the File System Access API and IndexedDB --------------------

const never = <T,>() => new Promise<T>(() => {})

class FakeFile {
  name: string
  body: string
  lastModified: number
  /** Every byte range read with slice(). */
  slices: [number, number][] = []
  /** Whole-file reads. */
  reads = 0
  constructor(name: string, body: string, lastModified = 1) {
    this.name = name
    this.body = body
    this.lastModified = lastModified
  }
  get size() {
    return this.body.length
  }
  async text() {
    this.reads++
    return this.body
  }
  slice(a: number, b: number) {
    this.slices.push([a, b])
    const part = this.body.slice(a, b)
    return { text: async () => part }
  }
}

const notFound = () => Object.assign(new Error('A requested file or directory could not be found.'), { name: 'NotFoundError' })

class FakeDir {
  kind = 'directory' as const
  name: string
  files = new Map<string, FakeFile>()
  dirs = new Map<string, FakeDir>()
  perm: PermissionState = 'granted'
  /** What the player answers when the browser asks. */
  answer: PermissionState = 'granted'
  asks = 0
  queries = 0
  /** Chrome never answers about this folder. */
  hangPermission = false
  hangFiles = false
  constructor(name: string) {
    this.name = name
  }
  file(name: string, body: string, lastModified = 1) {
    const f = new FakeFile(name, body, lastModified)
    this.files.set(name, f)
    return f
  }
  dir(name: string) {
    const d = new FakeDir(name)
    this.dirs.set(name, d)
    return d
  }
  /** Arena writing more of the log. */
  append(name: string, more: string) {
    const f = this.files.get(name)!
    f.body += more
    f.lastModified++
  }
  queryPermission = (): Promise<PermissionState> => {
    this.queries++
    return this.hangPermission ? never() : Promise.resolve(this.perm)
  }
  requestPermission = async (): Promise<PermissionState> => {
    this.asks++
    this.perm = this.answer
    return this.perm
  }
  getFileHandle = (name: string) => {
    if (this.hangFiles) return never<never>()
    const f = this.files.get(name)
    if (!f) return Promise.reject(notFound())
    return Promise.resolve({ kind: 'file' as const, name, getFile: async () => f as unknown as File })
  }
  /** How long looking into a subfolder takes. */
  delayMs = 0
  getDirectoryHandle = async (name: string) => {
    if (this.hangFiles) return never<never>()
    if (this.delayMs) await new Promise((r) => setTimeout(r, this.delayMs))
    const d = this.dirs.get(name)
    if (!d) throw notFound()
    return d
  }
}

/** Just enough of IndexedDB for the folder handle: one store, get / put / delete. */
function fakeIndexedDb() {
  const data = new Map<string, unknown>()
  const request = <T,>(result: T) => {
    const r: { result: T; onsuccess?: () => void; onerror?: () => void } = { result }
    queueMicrotask(() => r.onsuccess?.())
    return r
  }
  const store = {
    get: (k: string) => request(data.get(k)),
    put: (v: unknown, k: string) => {
      data.set(k, v)
      return request(k)
    },
    delete: (k: string) => {
      data.delete(k)
      return request(undefined)
    },
  }
  const db = { createObjectStore: () => store, transaction: () => ({ objectStore: () => store }) }
  return {
    data,
    open: () => {
      const r: { result: typeof db; onupgradeneeded?: () => void; onsuccess?: () => void; onerror?: () => void } = { result: db }
      queueMicrotask(() => {
        r.onupgradeneeded?.()
        r.onsuccess?.()
      })
      return r
    },
  }
}

const tick = () => new Promise<void>((r) => setTimeout(r, 0))
type PickerWindow = { showDirectoryPicker?: unknown }
let db: ReturnType<typeof fakeIndexedDb>
let pickerOpts: unknown[] = []

/** The next folder the player picks (null: they close the picker). */
function playerPicks(dir: FakeDir | null) {
  ;(window as PickerWindow).showDirectoryPicker = async (o: unknown) => {
    pickerOpts.push(o)
    if (!dir) throw Object.assign(new Error('The user aborted a request.'), { name: 'AbortError' })
    return dir
  }
}

/** A source as on a new visit: the remembered folder has been looked up. */
async function open(opts: { stuckMs?: number; filesMs?: number } = { stuckMs: 20, filesMs: 30 }) {
  const src = new BrowserLogSource(opts)
  await tick()
  await tick()
  expect(src.ready()).toBe(true)
  return src
}

const mtga = () => {
  const d = new FakeDir('MTGA')
  d.file('Player-prev.log', 'previous session\n')
  d.file('Player.log', 'this session\n')
  return d
}

beforeEach(() => {
  db = fakeIndexedDb()
  pickerOpts = []
  vi.stubGlobal('indexedDB', db)
})
afterEach(() => {
  vi.unstubAllGlobals()
  delete (window as PickerWindow).showDirectoryPicker
})

describe('BrowserLogSource: the folder', () => {
  it('can remember a folder only where the browser has the picker', async () => {
    const src = await open()
    expect(src.canPickFolder()).toBe(false)
    expect(await src.pickFolder()).toBe('unsupported')
    playerPicks(mtga())
    expect(src.canPickFolder()).toBe(true)
  })

  it('remembers the picked folder across visits', async () => {
    const dir = mtga()
    playerPicks(dir)
    const src = await open()
    expect(src.kind()).toBe('none')
    expect(await src.pickFolder({ startIn: 'documents' })).toBe('ok')
    expect(pickerOpts[0]).toMatchObject({ id: 'mtga-logs', mode: 'read', startIn: 'documents' })
    expect(src.kind()).toBe('folder')
    expect(src.label()).toBe('MTGA folder')
    expect(src.folderState()).toBe('ok')
    expect(db.data.get('folder')).toBe(dir)
    const next = await open()
    expect(next.kind()).toBe('folder')
    expect(next.folderName()).toBe('MTGA')
  })

  it('a closed picker changes nothing', async () => {
    playerPicks(null)
    const src = await open()
    expect(await src.pickFolder()).toBe('cancelled')
    expect(src.kind()).toBe('none')
    expect(db.data.size).toBe(0)
  })

  it('a pick a level or two short finds the MTGA folder inside', async () => {
    const low = new FakeDir('LocalLow')
    const inner = low.dir('Wizards Of The Coast').dir('MTGA')
    inner.file('Player.log', 'x')
    playerPicks(low)
    const src = await open()
    expect(await src.pickFolder()).toBe('ok')
    expect(src.folderName()).toBe('MTGA')
    expect(db.data.get('folder')).toBe(inner)
  })

  it('a folder with no Player.log yet is remembered, and says what is missing', async () => {
    const dir = new FakeDir('MTGA Logs')
    playerPicks(dir)
    const src = await open()
    const seen = vi.fn()
    src.subscribe(seen)
    expect(await src.pickFolder()).toBe('no-log')
    expect(src.kind()).toBe('folder')
    expect(src.folderState()).toBe('no-log')
    expect(db.data.get('folder')).toBe(dir)
    expect(seen).toHaveBeenCalled()
    expect(await src.read()).toEqual({ kind: 'no-log' })
    // Still remembered on the next visit, and still missing its log.
    const next = await open()
    expect(next.kind()).toBe('folder')
    expect(next.folderState()).toBe('no-log')
    // Arena starts and writes the log: the next quiet read picks it up.
    dir.file('Player.log', 'first game\n')
    expect(await next.read({ quiet: true })).toEqual({ kind: 'ok', files: [{ name: 'Player.log', text: 'first game\n' }] })
    expect(next.folderState()).toBe('ok')
  })

  it('when the log turns up one folder down, moves to that folder and remembers it', async () => {
    const docs = new FakeDir('Documents')
    playerPicks(docs)
    const src = await open()
    expect(await src.pickFolder()).toBe('no-log')
    const logs = docs.dir('MTGA Logs')
    logs.file('Player.log', 'game\n')
    await src.check()
    expect(src.folderState()).toBe('ok')
    expect(src.folderName()).toBe('MTGA Logs')
    expect(db.data.get('folder')).toBe(logs)
  })

  it('uploaded files replace the folder, and Disconnect forgets everything', async () => {
    playerPicks(mtga())
    const src = await open()
    await src.pickFolder()
    src.useFiles([new FakeFile('notes.pdf', 'no') as unknown as File])
    expect(src.kind()).toBe('folder') // not a log: ignored
    src.useFiles([new FakeFile('Player.log', 'now') as unknown as File, new FakeFile('Player-prev.log', 'before') as unknown as File])
    await tick()
    expect(src.kind()).toBe('files')
    expect(src.folderState()).toBeNull()
    expect(db.data.has('folder')).toBe(false)
    expect(await src.read()).toEqual({ kind: 'ok', files: [{ name: 'Player-prev.log', text: 'before' }, { name: 'Player.log', text: 'now' }] })
    src.disconnect()
    expect(src.kind()).toBe('none')
    expect(await src.read()).toEqual({ kind: 'no-source' })
  })
})

describe('BrowserLogSource: reading', () => {
  async function connected(dir = mtga()) {
    db.data.set('folder', dir)
    return { dir, src: await open() }
  }

  it('reads Player-prev.log, then Player.log', async () => {
    const { src } = await connected()
    expect(await src.read()).toEqual({ kind: 'ok', files: [{ name: 'Player-prev.log', text: 'previous session\n' }, { name: 'Player.log', text: 'this session\n' }] })
  })

  it('a quiet read skips a log that has not changed, per reader', async () => {
    const { dir, src } = await connected()
    expect((await src.read({ quiet: true })).kind).toBe('ok')
    const reads = dir.files.get('Player.log')!.reads
    expect(await src.read({ quiet: true })).toEqual({ kind: 'unchanged' })
    expect(dir.files.get('Player.log')!.reads).toBe(reads) // nothing was read again
    expect((await src.read({ quiet: true, reader: 'overlay' })).kind).toBe('ok')
    dir.append('Player.log', 'a new game\n')
    expect((await src.read({ quiet: true })).kind).toBe('ok')
    // A press of Sync always reads.
    expect((await src.read()).kind).toBe('ok')
  })

  it('forgetting a read makes the next quiet read take the same log again', async () => {
    const { src } = await connected()
    expect((await src.read({ quiet: true })).kind).toBe('ok')
    src.forget()
    expect((await src.read({ quiet: true })).kind).toBe('ok')
    expect((await src.read({ quiet: true })).kind).toBe('unchanged')
  })

  it('never asks for permission on a quiet read; a click asks once', async () => {
    const dir = mtga()
    dir.perm = 'prompt'
    const { src } = await connected(dir)
    expect(await src.read({ quiet: true })).toEqual({ kind: 'needs-permission' })
    expect(dir.asks).toBe(0)
    expect((await src.read()).kind).toBe('ok')
    expect(dir.asks).toBe(1)
    expect((await src.read({ quiet: true })).kind).toBe('unchanged')
  })

  it('a refused permission reads nothing', async () => {
    const dir = mtga()
    dir.perm = 'prompt'
    dir.answer = 'denied'
    const { src } = await connected(dir)
    expect(await src.read()).toEqual({ kind: 'denied' })
    expect(dir.files.get('Player.log')!.reads).toBe(0)
    // Blocked now: a quiet read says so too, without asking.
    expect(await src.read({ quiet: true })).toEqual({ kind: 'denied' })
    expect(dir.asks).toBe(1)
  })

  it('a permission box closed without an answer still needs one click (not denied)', async () => {
    const dir = mtga()
    dir.perm = 'prompt'
    dir.answer = 'prompt'
    const { src } = await connected(dir)
    expect(await src.read()).toEqual({ kind: 'needs-permission' })
  })

  it('says when a read had to ask for "Allow" (for the "Allow on every visit" tip)', async () => {
    const dir = mtga()
    dir.perm = 'prompt'
    const { src } = await connected(dir)
    expect(await src.read()).toMatchObject({ kind: 'ok', asked: true })
    src.forget()
    const again = await src.read()
    expect(again.kind).toBe('ok')
    expect((again as { asked?: boolean }).asked).toBeUndefined()
  })

  it('peek reads only the bytes Arena appended', async () => {
    const { dir, src } = await connected()
    const f = dir.files.get('Player.log')!
    expect(await src.peek('match-end')).toBeNull() // first look: remembers where the log ends
    expect(await src.peek('match-end')).toBeNull() // nothing new
    const was = f.size
    dir.append('Player.log', 'MatchCompleted\n')
    expect(await src.peek('match-end')).toBe('MatchCompleted\n')
    expect(f.slices).toEqual([[was, f.size]])
    expect(f.reads).toBe(0)
    // Arena restarted: a fresh, shorter log is not "appended" text.
    f.body = 'new'
    expect(await src.peek('match-end')).toBeNull()
    dir.append('Player.log', ' line')
    expect(await src.peek('match-end')).toBe(' line')
  })

  it('tail: the end of the log first (from a line start), then only what Arena appended; a fresh log from its start', async () => {
    const { dir, src } = await connected()
    const f = dir.files.get('Player.log')!
    f.body = 'aaaaaaaaaa\nbbbbbbbbbb\ncccc\n'
    expect(await src.tail('tracker', { backlog: 8 })).toEqual({ text: 'cccc\n', reset: true })
    expect(f.slices).toEqual([[f.size - 8, f.size]])
    expect(await src.tail('tracker')).toBeNull() // nothing new
    const was = f.size
    dir.append('Player.log', 'draw\n')
    expect(await src.tail('tracker')).toEqual({ text: 'draw\n', reset: false })
    expect(f.slices[1]).toEqual([was, f.size])
    expect(f.reads).toBe(0)
    // Arena restarted: the fresh, shorter log is read from its start.
    f.body = 'new\n'
    expect(await src.tail('tracker')).toEqual({ text: 'new\n', reset: true })
    // A short log is read whole on the first look.
    expect(await src.tail('other')).toEqual({ text: 'new\n', reset: true })
  })

  it('tail waits for permission without asking, and reads nothing from uploaded files', async () => {
    const dir = mtga()
    dir.perm = 'prompt'
    const { src } = await connected(dir)
    expect(await src.tail('tracker')).toBeNull()
    expect(dir.asks).toBe(0)
    src.useFiles([new File(['x\n'], 'Player.log')])
    expect(await src.tail('tracker')).toBeNull()
  })

  it('peek waits for permission without asking', async () => {
    const dir = mtga()
    dir.perm = 'prompt'
    const { src } = await connected(dir)
    expect(await src.peek('match-end')).toBeNull()
    expect(dir.asks).toBe(0)
  })

  it('a folder that lost its Player.log says so, on a read, a check and a peek', async () => {
    const { dir, src } = await connected()
    expect((await src.read()).kind).toBe('ok')
    dir.files.delete('Player.log')
    expect(await src.read()).toEqual({ kind: 'no-log' }) // Player-prev.log alone is not the log
    expect(src.folderState()).toBe('no-log')

    const b = await connected(mtga())
    await b.src.peek('match-end')
    b.dir.files.clear()
    const seen = vi.fn()
    b.src.subscribe(seen)
    expect(await b.src.peek('match-end')).toBeNull()
    expect(b.src.folderState()).toBe('no-log')
    expect(seen).toHaveBeenCalled()
    // Arena writes it again: the next look clears the warning.
    b.dir.file('Player.log', 'back\n')
    await b.src.check()
    expect(b.src.folderState()).toBe('ok')
  })

  it('on a new visit, already knows the remembered folder has no log', async () => {
    const dir = new FakeDir('MTGA Logs')
    const { src } = await connected(dir)
    await tick()
    expect(src.folderState()).toBe('no-log')
  })
})

describe('BrowserLogSource: a folder Chrome will not answer about', () => {
  it('Sync stops waiting and says the folder is stuck; a press asks Chrome again, never for permission', async () => {
    const dir = mtga()
    dir.hangPermission = true
    db.data.set('folder', dir)
    const src = await open({ stuckMs: 20, filesMs: 30 })
    expect(await src.read({ quiet: true })).toEqual({ kind: 'stuck' })
    expect(src.folderState()).toBe('stuck')
    const asked = dir.queries
    expect(await src.read()).toEqual({ kind: 'stuck' })
    expect(dir.queries).toBe(asked + 1)
    expect(dir.asks).toBe(0) // asking would hang too
    // The match-end watch leaves it alone.
    expect(await src.peek('match-end')).toBeNull()
    expect(dir.queries).toBe(asked + 1)
  })

  it('when Chrome answers again but wants "Allow", the folder is no longer stuck and a press of Sync asks', async () => {
    const dir = mtga()
    dir.hangPermission = true
    db.data.set('folder', dir)
    const src = await open()
    expect((await src.read()).kind).toBe('stuck')
    dir.hangPermission = false
    dir.perm = 'prompt'
    // A quiet look: answered, so not stuck (it just needs the click).
    await src.check()
    expect(src.folderState()).toBe('ok')
    expect(await src.read({ quiet: true })).toEqual({ kind: 'needs-permission' })
    expect(dir.asks).toBe(0)
    expect((await src.read()).kind).toBe('ok')
    expect(dir.asks).toBe(1)
  })

  it('a press of Sync on a stuck folder that now wants "Allow" prompts straight away', async () => {
    const dir = mtga()
    dir.hangPermission = true
    db.data.set('folder', dir)
    const src = await open()
    expect((await src.read()).kind).toBe('stuck')
    dir.hangPermission = false
    dir.perm = 'prompt'
    expect((await src.read()).kind).toBe('ok')
    expect(dir.asks).toBe(1)
    expect(src.folderState()).toBe('ok')
  })

  it('an answer that arrives after the wait was given up changes nothing', async () => {
    const docs = new FakeDir('Documents')
    docs.dir('MTGA Logs').file('Player.log', 'game\n')
    docs.delayMs = 15 // five subfolder looks before "MTGA Logs": slower than the 30 ms the files get
    db.data.set('folder', docs)
    const src = await open({ stuckMs: 20, filesMs: 30 })
    expect((await src.read()).kind).toBe('stuck')
    await new Promise((r) => setTimeout(r, 200))
    expect(src.folderState()).toBe('stuck')
    expect(src.folderName()).toBe('Documents')
    expect(db.data.get('folder')).toBe(docs)
  })

  it('two looks at once share one', async () => {
    const dir = mtga()
    db.data.set('folder', dir)
    const src = await open()
    const before = dir.queries
    await Promise.all([src.check(), src.check()])
    expect(dir.queries).toBe(before + 1)
  })

  it('also when it answers about permission but never opens the files', async () => {
    const dir = mtga()
    db.data.set('folder', dir)
    const src = await open()
    dir.hangFiles = true
    expect(await src.read()).toEqual({ kind: 'stuck' })
    expect(src.folderState()).toBe('stuck')
  })

  it('a later quiet look that gets an answer clears it', async () => {
    const dir = mtga()
    dir.hangPermission = true
    db.data.set('folder', dir)
    const src = await open()
    await src.check()
    expect(src.folderState()).toBe('stuck')
    dir.hangPermission = false
    await src.check()
    expect(src.folderState()).toBe('ok')
    expect((await src.read()).kind).toBe('ok')
  })

  it('picking the folder again clears it', async () => {
    const dir = mtga()
    dir.hangPermission = true
    db.data.set('folder', dir)
    const src = await open()
    expect((await src.read()).kind).toBe('stuck')
    const fresh = mtga()
    playerPicks(fresh)
    expect(await src.pickFolder()).toBe('ok')
    expect(src.folderState()).toBe('ok')
    expect((await src.read()).kind).toBe('ok')
  })

  it('a picked folder Chrome never answers about is not remembered', async () => {
    const dir = mtga()
    dir.hangFiles = true
    playerPicks(dir)
    const src = await open()
    expect(await src.pickFolder()).toBe('stuck')
    expect(src.kind()).toBe('none')
    expect(db.data.size).toBe(0)
  })

  it('waits 4 s for permission and 10 s for the files, as the live app does', async () => {
    const { STUCK_MS, FILES_MS } = await import('./logSource')
    expect([STUCK_MS, FILES_MS]).toEqual([4000, 10_000])
  })
})
