import { NOW_MS } from '../clock'
import { int, mulberry32, pick } from '../rand'
import { Listeners } from './listeners'

export interface AdminAccount {
  uid: string
  name: string
  email: string
  plan: 'Free' | 'Trial' | 'Ad-free' | 'AI Coach' | 'All access yearly'
  games: number
  lastSeen: string
  online: boolean
  section?: string
  blocked: boolean
  tickets: number
  flaggedPrompts: number
}

export interface Ticket {
  id: string
  uid: string
  subject: string
  body: string
  openedAt: string
  status: 'open' | 'answered' | 'removed'
}

export interface CrashIssue {
  id: string
  message: string
  where: string
  count: number
  users: number
  firstSeen: string
  lastSeen: string
  isNew: boolean
}

export interface Broadcast {
  text: string
  until: string
}

/** The admin page's data (live: admin Cloud Functions, Realtime Database presence, Firestore rollups). */
export interface AdminService {
  accounts(): AdminAccount[]
  tickets(): Ticket[]
  crashes(): CrashIssue[]
  traffic(): { day: string; visits: number; signIns: number; syncs: number }[]
  setBlocked(uid: string, blocked: boolean): void
  setTicket(id: string, status: Ticket['status']): void
  deleteTicket(id: string): void
  broadcast(): Broadcast | null
  /** A note at the top of every player's screen for 24 hours, until they close it. */
  sendBroadcast(text: string): void
  clearBroadcast(): void
  subscribe(fn: () => void): () => void
}

const FIRST = ['Ash', 'Bryn', 'Cole', 'Dara', 'Eli', 'Finn', 'Gale', 'Hana', 'Ivo', 'Jun', 'Kai', 'Lena', 'Milo', 'Nia', 'Omar', 'Pia', 'Quinn', 'Rae', 'Sol', 'Tess']
const PLANS: AdminAccount['plan'][] = ['Free', 'Free', 'Free', 'Trial', 'Ad-free', 'AI Coach', 'All access yearly']
const SECTIONS = ['Dashboard', 'Decks', 'Coach', 'Analysis', 'Limited', 'Overlay']
const SUBJECTS = [
  ['Sync finds no games', 'I pressed Sync and it says no games, but I played three today.'],
  ['Overlay not showing', 'The draft overlay window stays empty during my draft.'],
  ['Charged twice?', 'I see two charges for AI Coach this month.'],
  ['Deck missing', 'One of my decks never appears after a Sync.'],
  ['Feature idea', 'Could the dashboard show my rank history?'],
]
const ERRORS = [
  ['TypeError: Cannot read properties of undefined (reading "deckId")', 'sync_service · mergeMatches'],
  ['NotReadableError: The requested file could not be read', 'browser_folder · read'],
  ['QuotaExceededError: localStorage is full', 'game_cache · write'],
  ['RangeError: Maximum call stack size exceeded', 'json_block_scanner · feed'],
]

function seed(): { accounts: AdminAccount[]; tickets: Ticket[]; crashes: CrashIssue[] } {
  const r = mulberry32(4242)
  const accounts: AdminAccount[] = FIRST.map((f, i) => {
    const online = r() < 0.3
    return {
      uid: `u${(i + 1).toString().padStart(3, '0')}`,
      name: `${f}${int(r, 1, 99)}`,
      email: `${f.toLowerCase()}${i}@example.com`,
      plan: pick(r, PLANS),
      games: int(r, 0, 600),
      lastSeen: new Date(NOW_MS - int(r, 0, 14 * 24) * 3_600_000).toISOString(),
      online,
      section: online ? pick(r, SECTIONS) : undefined,
      blocked: false,
      tickets: int(r, 0, i === 3 ? 7 : 2),
      flaggedPrompts: i === 7 ? 3 : int(r, 0, 1),
    }
  })
  const tickets: Ticket[] = SUBJECTS.map(([subject, body], i) => ({ id: `t${i + 1}`, uid: accounts[(i * 3) % accounts.length].uid, subject, body, openedAt: new Date(NOW_MS - (i + 1) * 9 * 3_600_000).toISOString(), status: i === 4 ? 'answered' : 'open' }))
  const crashes: CrashIssue[] = ERRORS.map(([message, where], i) => ({ id: `c${i + 1}`, message, where, count: int(r, 1, 80), users: int(r, 1, 20), firstSeen: new Date(NOW_MS - (10 - i * 3) * 86_400_000).toISOString(), lastSeen: new Date(NOW_MS - i * 3_600_000).toISOString(), isNew: i === 0 }))
  return { accounts, tickets, crashes }
}

export const BROADCAST_KEY = 'acl-broadcast'

/** Made-up admin data; blocks, tickets and the broadcast change in memory (the broadcast is kept in this browser). */
export class FakeAdminService implements AdminService {
  private data = seed()
  private note: Broadcast | null
  private listeners = new Listeners()
  private readonly clock: () => number
  constructor(clock: () => number = Date.now) {
    this.clock = clock
    try {
      this.note = JSON.parse(localStorage.getItem(BROADCAST_KEY) ?? 'null')
    } catch {
      this.note = null
    }
  }
  accounts = () => this.data.accounts
  tickets = () => this.data.tickets
  crashes = () => this.data.crashes
  traffic() {
    const r = mulberry32(99)
    return Array.from({ length: 14 }, (_, i) => {
      const d = new Date(NOW_MS - (13 - i) * 86_400_000)
      const visits = 300 + int(r, 0, 250) + i * 12
      return { day: d.toISOString().slice(0, 10), visits, signIns: Math.round(visits * 0.3), syncs: Math.round(visits * 0.55) }
    })
  }
  private set(fn: () => void) {
    fn()
    this.listeners.notify()
  }
  setBlocked(uid: string, blocked: boolean) {
    this.set(() => (this.data = { ...this.data, accounts: this.data.accounts.map((a) => (a.uid === uid ? { ...a, blocked } : a)) }))
  }
  setTicket(id: string, status: Ticket['status']) {
    this.set(() => (this.data = { ...this.data, tickets: this.data.tickets.map((t) => (t.id === id ? { ...t, status } : t)) }))
  }
  deleteTicket(id: string) {
    this.set(() => (this.data = { ...this.data, tickets: this.data.tickets.filter((t) => t.id !== id) }))
  }
  broadcast = () => (this.note && Date.parse(this.note.until) > this.clock() ? this.note : null)
  sendBroadcast(text: string) {
    const t = text.trim().slice(0, 280)
    if (!t) return
    this.set(() => {
      this.note = { text: t, until: new Date(this.clock() + 86_400_000).toISOString() }
      try {
        localStorage.setItem(BROADCAST_KEY, JSON.stringify(this.note))
      } catch {
        /* fine */
      }
    })
  }
  clearBroadcast() {
    this.set(() => {
      this.note = null
      try {
        localStorage.removeItem(BROADCAST_KEY)
      } catch {
        /* fine */
      }
    })
  }
  subscribe = (fn: () => void) => this.listeners.subscribe(fn)
}

/** Over 5 tickets, 2+ flagged prompts: who the Trouble makers list shows. */
export const isTroubleMaker = (a: AdminAccount) => a.tickets > 5 || a.flaggedPrompts >= 2
