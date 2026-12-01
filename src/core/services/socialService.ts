import type { Deck, ManaColor, MatchResult } from '../models'
import { visibleDecks, winRate } from '../stats'
import { Listeners } from './listeners'

// ---- Ready to play -----------------------------------------------------------

/** Formats a player can be Ready to play in (the live server's list). 'Any': happy to play any. */
export const READY_FORMATS = ['Any', 'Standard', 'Pioneer', 'Historic', 'Timeless', 'Brawl', 'Competitive Brawl'] as const
export type ReadyFormat = (typeof READY_FORMATS)[number]
/** Best of 1, 3, or 0 for either. */
export type ReadyBo = 0 | 1 | 3
export const READY_NOTE_MAX = 80
/** Brawl on Arena is best of 1 only. */
export const readyBo1Only = (f: ReadyFormat) => f === 'Brawl' || f === 'Competitive Brawl'
export const readyLabel = (f: ReadyFormat, bo: ReadyBo) => `${f === 'Any' ? 'Any format' : f} · ${bo === 0 ? 'Bo1 or Bo3' : `Bo${bo}`}`

export interface ReadyState {
  format: ReadyFormat
  bestOf: ReadyBo
  note: string
  /** ISO: shown until then (an hour). */
  until: string
}

export interface ReadyPlayer {
  name: string
  format: ReadyFormat
  bestOf: ReadyBo
  note?: string
}

/** "Ready to play": tell friends you're up for a game (live: readyToPlay function + presence). */
export interface ReadyService {
  state(): ReadyState | null
  set(format: ReadyFormat, bestOf: ReadyBo, note: string): ReadyState
  clear(): void
  /** Friends ready right now (made up in the Lab). */
  others(): ReadyPlayer[]
  subscribe(fn: () => void): () => void
}

export class LocalReadyService implements ReadyService {
  private value: ReadyState | null = null
  private listeners = new Listeners()
  private readonly clock: () => number
  private readonly friends: ReadyPlayer[]
  constructor(friends: ReadyPlayer[] = [], clock: () => number = Date.now) {
    this.friends = friends
    this.clock = clock
  }
  state = () => (this.value && Date.parse(this.value.until) > this.clock() ? this.value : null)
  set(format: ReadyFormat, bestOf: ReadyBo, note: string): ReadyState {
    const bo = readyBo1Only(format) ? 1 : bestOf
    this.value = { format, bestOf: bo, note: note.trim().slice(0, READY_NOTE_MAX), until: new Date(this.clock() + 3_600_000).toISOString() }
    this.listeners.notify()
    return this.value
  }
  clear() {
    this.value = null
    this.listeners.notify()
  }
  others = () => this.friends
  subscribe = (fn: () => void) => this.listeners.subscribe(fn)
}

// ---- Share my profile ----------------------------------------------------------

export interface ShareSettings {
  enabled: boolean
  shareId: string | null
  displayName: string
  showDecks: boolean
  showRecord: boolean
}

/** What a public profile page shows: a snapshot, rebuilt when settings or games change. */
export interface PublicProfile {
  shareId: string
  displayName: string
  updatedAt: string
  record?: { wins: number; losses: number; winRate: number | null; games: number }
  decks?: { name: string; format: string; colors: ManaColor[]; wins: number; losses: number }[]
}

export interface ShareService {
  settings(): ShareSettings
  update(patch: Partial<Omit<ShareSettings, 'shareId'>>): void
  enable(): void
  stop(): void
  /** A new link; the old one stops working. */
  resetLink(): void
  /** Rebuilds the public page from these games (after a Sync or a settings change). */
  publish(decks: readonly Deck[], matches: readonly MatchResult[]): void
  /** The public page for a link, or null when it's off or unknown. */
  view(shareId: string): PublicProfile | null
  /** Times the page was opened by someone else. */
  views(): number
  recordView(shareId: string): void
  subscribe(fn: () => void): () => void
}

const SHARE_KEY = 'acl-share'
const PUBLIC_KEY = (id: string) => `acl-public-${id}`
const VIEWS_KEY = (id: string) => `acl-views-${id}`
const read = <T,>(k: string, f: T): T => {
  try {
    const r = localStorage.getItem(k)
    return r ? (JSON.parse(r) as T) : f
  } catch {
    return f
  }
}
const write = (k: string, v: unknown) => {
  try {
    if (v == null) localStorage.removeItem(k)
    else localStorage.setItem(k, JSON.stringify(v))
  } catch {
    /* fine */
  }
}
const newId = () => Math.random().toString(36).slice(2, 10)

/** Share links kept in this browser (live: publicProfiles/{shareId} in Firestore, readable by anyone with the link). */
export class LocalShareService implements ShareService {
  private value: ShareSettings
  private listeners = new Listeners()
  constructor() {
    this.value = read<ShareSettings>(SHARE_KEY, { enabled: false, shareId: null, displayName: 'Arena player', showDecks: true, showRecord: true })
  }
  settings = () => this.value
  private save(v: ShareSettings) {
    this.value = v
    write(SHARE_KEY, v)
    this.listeners.notify()
  }
  update(patch: Partial<Omit<ShareSettings, 'shareId'>>) {
    this.save({ ...this.value, ...patch, displayName: (patch.displayName ?? this.value.displayName).slice(0, 40) })
  }
  enable() {
    this.save({ ...this.value, enabled: true, shareId: this.value.shareId ?? newId() })
  }
  stop() {
    if (this.value.shareId) write(PUBLIC_KEY(this.value.shareId), null)
    this.save({ ...this.value, enabled: false })
  }
  resetLink() {
    if (this.value.shareId) write(PUBLIC_KEY(this.value.shareId), null)
    this.save({ ...this.value, shareId: newId() })
  }
  publish(decks: readonly Deck[], matches: readonly MatchResult[]) {
    const s = this.value
    if (!s.enabled || !s.shareId) return
    const wins = matches.filter((m) => m.won).length
    const p: PublicProfile = {
      shareId: s.shareId,
      displayName: s.displayName.trim() || 'Arena player',
      updatedAt: new Date().toISOString(),
      record: s.showRecord ? { wins, losses: matches.length - wins, winRate: winRate(matches), games: matches.length } : undefined,
      decks: s.showDecks
        ? visibleDecks(decks).map((d) => {
            const ms = matches.filter((m) => m.deckId === d.id)
            const w = ms.filter((m) => m.won).length
            return { name: d.name, format: d.format, colors: d.colors, wins: w, losses: ms.length - w }
          }).filter((d) => d.wins + d.losses > 0).sort((a, b) => b.wins + b.losses - (a.wins + a.losses)).slice(0, 12)
        : undefined,
    }
    write(PUBLIC_KEY(s.shareId), p)
  }
  view = (shareId: string) => read<PublicProfile | null>(PUBLIC_KEY(shareId), null)
  views = () => (this.value.shareId ? read<number>(VIEWS_KEY(this.value.shareId), 0) : 0)
  recordView(shareId: string) {
    if (shareId === this.value.shareId) return // your own visits don't count
    write(VIEWS_KEY(shareId), read<number>(VIEWS_KEY(shareId), 0) + 1)
  }
  subscribe = (fn: () => void) => this.listeners.subscribe(fn)
}
