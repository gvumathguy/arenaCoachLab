import { NOW_MS } from '../clock'
import {
  ADMIN_NOTES_LIMIT, CLOSED_MESSAGE, ISSUE_LIMITS, IssueFailure, LIMIT_MESSAGE, adminThreadFields, adminThreadId, checkDraft, cleanIssueText, issueDay, issueFields,
  newestFirst, sortTickets, ticketCounts, ticketFromDoc, ticketId,
  type AdminNote, type IssueDraft, type IssueMessage, type IssueStatus, type IssueTicket, type TicketCounts,
} from '../tickets'
import type { AuthService } from './accountService'
import { Listeners } from './listeners'

/** Stops a watch. */
export type Unwatch = () => void

/**
 * Support tickets, both sides (live `SupportTickets`). The player's calls act for the signed-in
 * account (in the Lab's demo data, the demo player); admin calls are allowed to admins only (the
 * rules refuse them to anyone else; the local fake checks the account's admin flag). Watches
 * call `on` at once (or when the first answer arrives) and on every change, until stopped.
 */
export interface TicketService {
  // ---- the player ----
  /** Creates a ticket in the day's next free slot; throws IssueFailure after 5 today. */
  submit(draft: IssueDraft): Promise<IssueTicket>
  /** The player's tickets, newest first. */
  watchMine(on: (list: IssueTicket[]) => void, onError?: (e: Error) => void): Unwatch
  /** One ticket (null: missing or not yours). */
  watchTicket(id: string, on: (t: IssueTicket | null) => void, onError?: (e: Error) => void): Unwatch
  /** A ticket's chat, oldest first. */
  watchMessages(id: string, on: (list: IssueMessage[]) => void, onError?: (e: Error) => void): Unwatch
  /** The player replies (not on a closed ticket); stamps lastSeenAt with it. */
  userReply(id: string, text: string): Promise<void>
  /** The player has read the thread (lastSeenAt). */
  markSeen(id: string): Promise<void>
  /** The player reopens a closed ticket. */
  reopen(id: string): Promise<void>
  /** Clears users/{uid}.supportUnread. */
  clearUnread(): Promise<void>
  /** users/{uid}.supportUnread: support replied (the Settings dot). */
  watchUnread(on: (unread: boolean) => void): Unwatch

  // ---- admins ----
  /** Admin › Technical support: the newest 100 and every open or in-progress ticket, sorted (oldest open first). */
  adminList(): Promise<IssueTicket[]>
  /** Open, in progress, closed this month, closed. */
  adminCounts(): Promise<TicketCounts>
  /** Open + in progress (the Admin nav badge); null when it couldn't be read. */
  openTicketCount(): Promise<number | null>
  /** One account's tickets, newest first. */
  userTickets(uid: string, limit?: number): Promise<IssueTicket[]>
  /** Admin reply: the message, lastAdminReplyAt (in progress when it was open) and the player's unread flag. */
  adminReply(t: IssueTicket, text: string): Promise<void>
  /** An email ticket answered by email: lastAdminReplyAt and in progress. */
  markReplied(t: IssueTicket): Promise<void>
  /** Status change; closing records who closed it (the admin's own uid and email). */
  setStatus(t: IssueTicket, status: IssueStatus): Promise<void>
  /** Remove (hidden from the admin list) or Restore. */
  setRemoved(tickets: IssueTicket[], removed: boolean): Promise<void>
  /** Deletes tickets for good, with their messages and admin notes. */
  deleteTickets(tickets: IssueTicket[]): Promise<void>
  /** The newest thread an admin started with `uid` that isn't closed. */
  openAdminThread(uid: string): Promise<IssueTicket | null>
  /** Starts a thread with `uid`: the ticket, the first message and the player's unread flag. */
  adminStartThread(uid: string, text: string): Promise<IssueTicket>
  /** The newest 50 admin notes on a ticket, oldest first. */
  adminNotes(ticketId: string): Promise<AdminNote[]>
  /** Adds a note (cleaned, capped); throws "Write a note first." when empty. */
  addAdminNote(ticketId: string, text: string): Promise<AdminNote>
  /** Deletes a note (its author only, in the rules). */
  deleteAdminNote(ticketId: string, noteId: string): Promise<void>

  // ---- this browser ----
  /** The account was deleted: the tickets kept in this browser go (the server's stay, as live's `deleteAccount` leaves them). */
  forgetLocal(): void
  /** Reset Lab data: the demo's made-up tickets back as they were. */
  resetDemo(): void
}

/** The demo player's account id (demo data's tickets belong to it). */
export const DEMO_TICKET_UID = 'demo-player'
export const TICKETS_KEY = 'acl-tickets-v1'
export const NOTE_EMPTY = 'Write a note first.'
const ADMINS_ONLY = 'Admins only.'

interface TicketData {
  tickets: Record<string, IssueTicket>
  messages: Record<string, IssueMessage[]>
  notes: Record<string, AdminNote[]>
  unread: Record<string, boolean>
}

type Store = { getItem(k: string): string | null; setItem(k: string, v: string): void; removeItem?(k: string): void }

const empty = (): TicketData => ({ tickets: {}, messages: {}, notes: {}, unread: {} })

/** The newest admin-started thread that isn't closed. */
function newestOpenThread(list: IssueTicket[]): IssueTicket | null {
  return newestFirst(list.filter((t) => t.fromSupport && t.status !== 'closed'))[0] ?? null
}

/**
 * Tickets kept in this browser (no backend). `demo`: the demo data's made-up tickets (the demo
 * player's and other accounts', in memory, gone on reload); otherwise the player's own, kept in
 * `store` (localStorage in the app). Admin calls need an admin account.
 * `SwitchableTicketService` shows one or the other, so the two never mix.
 */
export class LocalTicketService implements TicketService {
  private readonly auth: AuthService
  private readonly demo: boolean
  private readonly store?: Store
  private readonly now: () => number
  private data: TicketData
  private listeners = new Listeners()
  private seq = 0

  constructor(opts: { auth: AuthService; demo?: boolean; store?: Store; now?: () => number }) {
    this.auth = opts.auth
    this.demo = opts.demo ?? false
    this.store = this.demo ? undefined : opts.store
    this.now = opts.now ?? Date.now
    this.data = this.demo ? demoTickets() : this.load()
    opts.auth.subscribe(() => this.listeners.notify())
  }

  private load(): TicketData {
    try {
      const raw = this.store?.getItem(TICKETS_KEY)
      return raw ? { ...empty(), ...(JSON.parse(raw) as TicketData) } : empty()
    } catch {
      return empty()
    }
  }

  private change(fn: (d: TicketData) => void) {
    fn(this.data)
    if (this.store) {
      try {
        this.store.setItem(TICKETS_KEY, JSON.stringify(this.data))
      } catch {
        /* not kept (storage full or denied) */
      }
    }
    this.listeners.notify()
  }

  forgetLocal() {
    this.data = this.demo ? demoTickets() : empty()
    try {
      this.store?.removeItem?.(TICKETS_KEY)
    } catch {
      /* nothing kept to remove */
    }
    this.listeners.notify()
  }

  resetDemo() {
    if (!this.demo) return
    this.data = demoTickets()
    this.listeners.notify()
  }

  private uid(): string {
    if (this.demo) return DEMO_TICKET_UID
    return this.auth.user()?.uid ?? 'this-browser'
  }

  private owns(id: string): boolean {
    const t = this.data.tickets[id]
    return !!t && (t.uid === this.uid() || !!this.auth.user()?.admin)
  }

  private iso = () => new Date(this.now()).toISOString()

  private watch<T>(read: () => T, on: (v: T) => void): Unwatch {
    on(read())
    return this.listeners.subscribe(() => on(read()))
  }

  private admin(): { uid: string; email: string } {
    const u = this.auth.user()
    if (!u?.admin) throw new IssueFailure(ADMINS_ONLY)
    return { uid: u.uid, email: u.email ?? '' }
  }

  private message(fromAdmin: boolean, text: string) {
    const m: IssueMessage = { id: `m${this.now()}-${++this.seq}`, fromAdmin, text: cleanIssueText(text, ISSUE_LIMITS.message), at: this.iso() }
    if (!m.text) throw new IssueFailure('Write a message first.')
    return m
  }

  private patch(id: string, p: Partial<IssueTicket>, drop: (keyof IssueTicket)[] = []) {
    this.change((d) => {
      const t = d.tickets[id]
      if (!t) return
      const next = { ...t, ...p }
      for (const k of drop) delete next[k]
      d.tickets[id] = next
    })
  }

  // ---- the player ----

  async submit(draft: IssueDraft): Promise<IssueTicket> {
    checkDraft(draft)
    const uid = this.uid()
    const day = issueDay(this.now())
    for (let slot = 1; slot <= ISSUE_LIMITS.perDay; slot++) {
      const id = ticketId(uid, day, slot)
      if (this.data.tickets[id]) continue
      const t = ticketFromDoc(id, { ...issueFields(uid, draft, day, slot), createdAt: this.iso() })
      this.change((d) => { d.tickets[id] = t })
      return t
    }
    throw new IssueFailure(LIMIT_MESSAGE)
  }

  watchMine(on: (list: IssueTicket[]) => void): Unwatch {
    return this.watch(() => newestFirst(Object.values(this.data.tickets).filter((t) => t.uid === this.uid())), on)
  }

  watchTicket(id: string, on: (t: IssueTicket | null) => void): Unwatch {
    return this.watch(() => {
      const t = this.data.tickets[id]
      return t && (t.uid === this.uid() || this.auth.user()?.admin) ? t : null
    }, on)
  }

  watchMessages(id: string, on: (list: IssueMessage[]) => void): Unwatch {
    return this.watch(() => (this.owns(id) ? [...(this.data.messages[id] ?? [])] : []), on)
  }

  async userReply(id: string, text: string) {
    const t = this.data.tickets[id]
    if (!t || t.uid !== this.uid()) throw new IssueFailure('This issue isn’t available.')
    if (t.status === 'closed') throw new IssueFailure(CLOSED_MESSAGE)
    const m = this.message(false, text)
    this.change((d) => {
      d.messages[id] = [...(d.messages[id] ?? []), m]
      d.tickets[id] = { ...d.tickets[id], lastSeenAt: this.iso() }
    })
  }

  async markSeen(id: string) {
    if (this.data.tickets[id]?.uid === this.uid()) this.patch(id, { lastSeenAt: this.iso() })
  }

  async reopen(id: string) {
    const t = this.data.tickets[id]
    // Only the status, as live (the rules allow the owner nothing else): the closed fields stay.
    if (t?.uid === this.uid() && t.status === 'closed') this.patch(id, { status: 'open' })
  }

  async clearUnread() {
    const uid = this.uid()
    this.change((d) => { d.unread[uid] = false })
  }

  watchUnread(on: (unread: boolean) => void): Unwatch {
    return this.watch(() => this.data.unread[this.uid()] === true, on)
  }

  // ---- admins ----

  async adminList() {
    this.admin()
    return sortTickets(Object.values(this.data.tickets))
  }

  async adminCounts() {
    this.admin()
    return ticketCounts(Object.values(this.data.tickets), this.now())
  }

  async openTicketCount() {
    try {
      const c = await this.adminCounts()
      return c.open + c.inProgress
    } catch {
      return null
    }
  }

  async userTickets(uid: string, limit = 50) {
    this.admin()
    return newestFirst(Object.values(this.data.tickets).filter((t) => t.uid === uid)).slice(0, limit)
  }

  async adminReply(t: IssueTicket, text: string) {
    this.admin()
    const m = this.message(true, text)
    this.change((d) => {
      const cur = d.tickets[t.id] ?? t
      d.messages[t.id] = [...(d.messages[t.id] ?? []), m]
      d.tickets[t.id] = { ...cur, lastAdminReplyAt: this.iso(), status: cur.status === 'open' ? 'in_progress' : cur.status }
      d.unread[cur.uid] = true
    })
  }

  async markReplied(t: IssueTicket) {
    this.admin()
    const cur = this.data.tickets[t.id] ?? t
    this.patch(t.id, { lastAdminReplyAt: this.iso(), status: cur.status === 'open' ? 'in_progress' : cur.status })
  }

  async setStatus(t: IssueTicket, status: IssueStatus) {
    const a = this.admin()
    if (status === 'closed') this.patch(t.id, { status, closedAt: this.iso(), closedByEmail: a.email || undefined })
    else this.patch(t.id, { status }, ['closedAt', 'closedByEmail'])
  }

  async setRemoved(tickets: IssueTicket[], removed: boolean) {
    const a = this.admin()
    for (const t of tickets) {
      if (removed) this.patch(t.id, { removed: true, removedBy: a.email })
      else this.patch(t.id, { removed: false }, ['removedBy'])
    }
  }

  async deleteTickets(tickets: IssueTicket[]) {
    this.admin()
    this.change((d) => {
      for (const t of tickets) {
        delete d.tickets[t.id]
        delete d.messages[t.id]
        delete d.notes[t.id]
      }
    })
  }

  async openAdminThread(uid: string) {
    this.admin()
    return newestOpenThread(Object.values(this.data.tickets).filter((t) => t.uid === uid))
  }

  async adminStartThread(uid: string, text: string) {
    const a = this.admin()
    let id = adminThreadId(uid, this.now())
    while (this.data.tickets[id]) id = `${id}0`
    const at = this.iso()
    const t = ticketFromDoc(id, { ...adminThreadFields(uid, a.uid), createdAt: at, lastAdminReplyAt: at })
    const m = this.message(true, text)
    this.change((d) => {
      d.tickets[id] = t
      d.messages[id] = [m]
      d.unread[uid] = true
    })
    return t
  }

  async adminNotes(ticketId: string) {
    this.admin()
    return (this.data.notes[ticketId] ?? []).slice(-ADMIN_NOTES_LIMIT)
  }

  async addAdminNote(ticketId: string, text: string) {
    const a = this.admin()
    const clean = cleanIssueText(text, ISSUE_LIMITS.adminNote)
    if (!clean) throw new IssueFailure(NOTE_EMPTY)
    const n: AdminNote = { id: `n${this.now()}-${++this.seq}`, text: clean, authorUid: a.uid, authorEmail: a.email, createdAt: this.iso() }
    this.change((d) => { d.notes[ticketId] = [...(d.notes[ticketId] ?? []), n] })
    return n
  }

  async deleteAdminNote(ticketId: string, noteId: string) {
    const a = this.admin()
    this.change((d) => { d.notes[ticketId] = (d.notes[ticketId] ?? []).filter((n) => n.id !== noteId || n.authorUid !== a.uid) })
  }
}

/**
 * The demo's tickets while demo data shows, the player's own otherwise (this browser, or
 * Firestore with the backend on), so a ticket written on demo data never reaches the account.
 * Watches move to the other service only when that flips, not on every deck change.
 */
export class SwitchableTicketService implements TicketService {
  private readonly isDemo: () => boolean
  private readonly demo: TicketService
  private readonly player: TicketService
  private readonly flips = new Listeners()
  private last: boolean

  constructor(opts: { isDemo: () => boolean; demo: TicketService; player: TicketService; subscribeSource?: (fn: () => void) => () => void }) {
    this.isDemo = opts.isDemo
    this.demo = opts.demo
    this.player = opts.player
    this.last = opts.isDemo()
    opts.subscribeSource?.(() => {
      const now = this.isDemo()
      if (now === this.last) return
      this.last = now
      this.flips.notify()
    })
  }

  private get on(): TicketService {
    return this.isDemo() ? this.demo : this.player
  }

  /** A watch on the service showing now, moved over when demo and the player's data swap. */
  private follow(start: (s: TicketService) => Unwatch): Unwatch {
    let off = start(this.on)
    const stop = this.flips.subscribe(() => {
      off()
      off = start(this.on)
    })
    return () => {
      stop()
      off()
    }
  }

  submit = (d: IssueDraft) => this.on.submit(d)
  watchMine = (on: (l: IssueTicket[]) => void, onError?: (e: Error) => void) => this.follow((s) => s.watchMine(on, onError))
  watchTicket = (id: string, on: (t: IssueTicket | null) => void, onError?: (e: Error) => void) => this.follow((s) => s.watchTicket(id, on, onError))
  watchMessages = (id: string, on: (l: IssueMessage[]) => void, onError?: (e: Error) => void) => this.follow((s) => s.watchMessages(id, on, onError))
  watchUnread = (on: (v: boolean) => void) => this.follow((s) => s.watchUnread(on))
  userReply = (id: string, text: string) => this.on.userReply(id, text)
  markSeen = (id: string) => this.on.markSeen(id)
  reopen = (id: string) => this.on.reopen(id)
  clearUnread = () => this.on.clearUnread()
  adminList = () => this.on.adminList()
  adminCounts = () => this.on.adminCounts()
  openTicketCount = () => this.on.openTicketCount()
  userTickets = (uid: string, limit?: number) => this.on.userTickets(uid, limit)
  adminReply = (t: IssueTicket, text: string) => this.on.adminReply(t, text)
  markReplied = (t: IssueTicket) => this.on.markReplied(t)
  setStatus = (t: IssueTicket, status: IssueStatus) => this.on.setStatus(t, status)
  setRemoved = (ts: IssueTicket[], removed: boolean) => this.on.setRemoved(ts, removed)
  deleteTickets = (ts: IssueTicket[]) => this.on.deleteTickets(ts)
  openAdminThread = (uid: string) => this.on.openAdminThread(uid)
  adminStartThread = (uid: string, text: string) => this.on.adminStartThread(uid, text)
  adminNotes = (id: string) => this.on.adminNotes(id)
  addAdminNote = (id: string, text: string) => this.on.addAdminNote(id, text)
  deleteAdminNote = (id: string, noteId: string) => this.on.deleteAdminNote(id, noteId)
  forgetLocal() {
    this.demo.forgetLocal()
    this.player.forgetLocal()
  }
  resetDemo() {
    this.demo.resetDemo()
  }
}

/**
 * A ticket service that arrives later (the backend's Firebase code is fetched on first use):
 * calls wait for it; watches start when it arrives, unless stopped before.
 */
export function deferredTickets(ready: Promise<TicketService>): TicketService {
  const call = (name: keyof TicketService) => async (...args: unknown[]) => ((await ready)[name] as (...a: unknown[]) => unknown)(...args)
  const watch = (name: keyof TicketService) => (...args: unknown[]): Unwatch => {
    let off: Unwatch | undefined
    let stopped = false
    void ready.then((s) => {
      if (!stopped) off = (s[name] as (...a: unknown[]) => Unwatch)(...args)
    }, (e: unknown) => {
      // The backend failed to start: the watch's error callback (when it has one) hears it.
      const onError = args[ERROR_ARG[name] ?? -1]
      if (typeof onError === 'function') onError(e instanceof Error ? e : new Error(String(e)))
    })
    return () => {
      stopped = true
      off?.()
    }
  }
  // Where each watch takes its error callback.
  const ERROR_ARG: Partial<Record<keyof TicketService, number>> = { watchMine: 1, watchTicket: 2, watchMessages: 2 }
  const watches = new Set<keyof TicketService>(['watchMine', 'watchTicket', 'watchMessages', 'watchUnread'])
  const names: (keyof TicketService)[] = [
    'submit', 'watchMine', 'watchTicket', 'watchMessages', 'userReply', 'markSeen', 'reopen', 'clearUnread', 'watchUnread',
    'adminList', 'adminCounts', 'openTicketCount', 'userTickets', 'adminReply', 'markReplied', 'setStatus', 'setRemoved', 'deleteTickets',
    'openAdminThread', 'adminStartThread', 'adminNotes', 'addAdminNote', 'deleteAdminNote',
  ]
  // The real service keeps nothing of the player's in this browser: these do nothing there.
  const local = (name: 'forgetLocal' | 'resetDemo') => () => void ready.then((s) => s[name]()).catch(() => {})
  return { ...Object.fromEntries(names.map((n) => [n, watches.has(n) ? watch(n) : call(n)])), forgetLocal: local('forgetLocal'), resetDemo: local('resetDemo') } as unknown as TicketService
}

const h = (hoursBefore: number) => new Date(NOW_MS - hoursBefore * 3_600_000).toISOString()

/**
 * Demo data: the demo player's tickets (one with a support reply not yet read, one closed) and
 * other accounts' (the Admin page's u001… accounts), an admin-started thread, a removed one and
 * a private note. Times sit before the demo date.
 */
export function demoTickets(): TicketData {
  const d = empty()
  const add = (id: string, fields: Record<string, unknown>, messages: [boolean, string, number][] = []) => {
    d.tickets[id] = ticketFromDoc(id, fields)
    if (messages.length) d.messages[id] = messages.map(([fromAdmin, text, at], i) => ({ id: `${id}-m${i + 1}`, fromAdmin, text, at: h(at) }))
  }
  const base = { device: 'Chrome on Windows', appVersion: 'Lab', plan: 'Free' }
  const me = DEMO_TICKET_UID
  add(`${me}_2026-11-29_1`, { ...base, uid: me, category: 'sync', contactMethod: 'chat', status: 'in_progress', createdAt: h(51), lastAdminReplyAt: h(39), subject: 'Last night’s games didn’t sync', body: 'I played four Bo1 matches last night and only two show up after a Sync. Detailed Logs is on.' }, [
    [true, 'Thanks for the report. Arena starts a new Player.log each time it opens, so games from before a restart are in Player-prev.log. Can you upload that file too, from Settings › Arena log?', 39],
  ])
  add(`${me}_2026-11-20_1`, { ...base, uid: me, category: 'bug', contactMethod: 'chat', status: 'closed', createdAt: h(268), lastAdminReplyAt: h(250), lastSeenAt: h(240), closedAt: h(238), closedByEmail: 'ana@example.com', subject: 'Deck names cut off on my phone', body: 'Long deck names end with … on the Decks page, so I can’t tell two of mine apart.' }, [
    [true, 'Thanks! Long names now wrap onto a second line. It’s in today’s update.', 250],
    [false, 'Looks good now, thanks.', 240],
  ])
  add('u001_2026-11-30_1', { ...base, uid: 'u001', plan: 'AI Coach', category: 'account_billing', contactMethod: 'email', email: 'ash0@example.com', status: 'open', createdAt: h(20), subject: 'Charged twice for AI Coach', body: 'My card shows two charges for AI Coach this month, four minutes apart.' })
  add('u004_2026-11-30_1', { ...base, uid: 'u004', device: 'Edge on Windows', category: 'bug', contactMethod: 'chat', status: 'open', createdAt: h(14), subject: 'Overlay window opens blank', body: 'The draft overlay window opens, but stays empty for the whole draft.' })
  add('u004_2026-11-28_1', { ...base, uid: 'u004', category: 'sync', contactMethod: 'chat', status: 'in_progress', createdAt: h(70), lastAdminReplyAt: h(60), lastSeenAt: h(58), subject: 'Sync finds no games', body: 'I pressed Sync and it says no games, but I played three today.' }, [
    [true, 'Is Detailed Logs ticked in Arena (Options › Account)? Without it the log has no game data.', 60],
    [false, 'It wasn’t. Ticked it and restarted, I’ll play a game tonight.', 58],
  ])
  add('u007_2026-11-24_1', { ...base, uid: 'u007', plan: 'All access yearly', category: 'feature', contactMethod: 'chat', status: 'closed', createdAt: h(170), lastAdminReplyAt: h(160), closedAt: h(150), closedByEmail: 'ana@example.com', subject: 'Rank history on the dashboard', body: 'Could the dashboard show how my rank moved over the season?' }, [
    [true, 'Good idea, it’s on our list for the next season.', 160],
  ])
  add('u010_2026-11-18_1', { ...base, uid: 'u010', category: 'other', contactMethod: 'chat', status: 'open', removed: true, removedBy: 'ana@example.com', createdAt: h(320), subject: 'asdf', body: 'test test' })
  const thread = adminThreadId('u013', Date.parse(h(30)))
  add(thread, { ...adminThreadFields('u013', 'admin-ana'), createdAt: h(30), lastAdminReplyAt: h(30) }, [
    [true, 'Hi! We saw a sync error on your account yesterday. Is everything working again?', 30],
  ])
  d.notes['u001_2026-11-30_1'] = [{ id: 'n1', text: 'Two receipts in RevenueCat, 4 minutes apart. Refund requested for the second.', authorUid: 'admin-ana', authorEmail: 'ana@example.com', createdAt: h(18) }]
  d.unread[me] = true
  d.unread.u013 = true
  return d
}
