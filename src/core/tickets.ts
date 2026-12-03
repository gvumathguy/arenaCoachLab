/**
 * Support tickets ("Submit an issue", "Your issues"), ported from the live
 * app's core/services/support_tickets.dart. Pure: no React, no Firebase.
 *
 * Live's documents (Firestore rules only, no Cloud Function):
 * - supportTickets/{uid}_{yyyy-mm-dd}_{1..5}: the ticket. The id's slot caps it at 5 a user a
 *   day (the rules check the id). The owner creates it (status open) and may only mark it seen
 *   (lastSeenAt) or reopen it once closed; admins move it open → in progress → closed (closedAt,
 *   closedBy, closedByEmail, closedMonth) and stamp lastAdminReplyAt.
 * - supportTickets/{id}/messages/{mid}: the chat, {from: user|admin, text, at}.
 * - supportTickets/{uid}_admin_{ms}: a thread an admin starts (subject "Message from support").
 * - users/{uid}.supportUnread: set by an admin on reply, cleared by the player.
 * - adminTicketNotes/{ticketId}/notes/{nid}: admins' private notes {text, authorUid, authorEmail, createdAt}.
 */
import { sanitize } from './coachQuota'

export type IssueCategory = 'bug' | 'sync' | 'account_billing' | 'feature' | 'other'
export const ISSUE_CATEGORIES: { id: IssueCategory; label: string }[] = [
  { id: 'bug', label: 'Bug' },
  { id: 'sync', label: 'Sync' },
  { id: 'account_billing', label: 'Account / billing' },
  { id: 'feature', label: 'Feature request' },
  { id: 'other', label: 'Other' },
]
export const categoryLabel = (c: IssueCategory) => ISSUE_CATEGORIES.find((x) => x.id === c)?.label ?? 'Other'

export type ContactMethod = 'chat' | 'email'
export const CONTACT_LABEL: Record<ContactMethod, string> = { chat: 'Chat in the app', email: 'Email me' }

export type IssueStatus = 'open' | 'in_progress' | 'closed'
export const STATUS_LABEL: Record<IssueStatus, string> = { open: 'Open', in_progress: 'In progress', closed: 'Closed' }

/** Caps (the rules enforce the same). */
export const ISSUE_LIMITS = { subject: 120, body: 4000, message: 2000, email: 254, perDay: 5, adminNote: 2000 } as const
/** The most admin notes one ticket view reads (the newest). */
export const ADMIN_NOTES_LIMIT = 50
/** The subject of a thread an admin starts. */
export const ADMIN_THREAD_SUBJECT = 'Message from support'

export const LIMIT_MESSAGE = 'You can submit up to 5 issues a day. Please add to an open one instead.'
export const CLOSED_MESSAGE = 'This issue is closed. Reopen it to reply.'
/** Live's form check for the reply-to address (the rules' pattern is the same idea). */
export const EMAIL_PATTERN = /^[^@\s]+@[^@\s]+\.[^@\s]+$/

export interface IssueTicket {
  id: string
  uid: string
  category: IssueCategory
  subject: string
  body: string
  contactMethod: ContactMethod
  status: IssueStatus
  /** Only when the player chose "Email me". */
  email?: string
  /** ISO 8601 times. */
  createdAt?: string
  closedAt?: string
  lastAdminReplyAt?: string
  lastSeenAt?: string
  device: string
  appVersion: string
  plan: string
  /** An admin started this thread (initiatedBy 'admin'): no description. */
  fromSupport: boolean
  /** The admin who closed it (their sign-in email). */
  closedByEmail?: string
  /** Removed from the admin list (soft delete), and by whom. */
  removed: boolean
  removedBy?: string
}

export interface IssueMessage {
  id: string
  fromAdmin: boolean
  text: string
  at?: string
}

/** An admin's private note on a ticket (never shown to the ticket's owner). */
export interface AdminNote {
  id: string
  text: string
  authorUid: string
  authorEmail: string
  createdAt?: string
}

/** A new ticket, as the form fills it in. */
export interface IssueDraft {
  category: IssueCategory
  subject: string
  body: string
  contactMethod: ContactMethod
  email?: string
  device?: string
  appVersion?: string
  plan?: string
}

/** Admin › Technical support counts (live LiveCounts tickets*). */
export interface TicketCounts {
  open: number
  inProgress: number
  closedMonth: number
  closed: number
}

/** A refusal said to the player in these words. */
export class IssueFailure extends Error {}

/**
 * Free text as stored (live `cleanIssueText`, sanitize.dart): line endings made \n, control and
 * invisible characters out (the shared `sanitize`), markup and stray angle brackets out, trimmed,
 * then capped at `max` code points (never splitting an emoji) and trimmed at the end again.
 */
export function cleanIssueText(s: string, max: number): string {
  const text = sanitize(s.replace(/\r\n?/g, '\n'), Number.MAX_SAFE_INTEGER)
    .replace(/<[^<>]*>/g, '')
    .replace(/[<>]/g, '')
    .trim()
  const points = Array.from(text)
  return points.length <= max ? text : points.slice(0, max).join('').trimEnd()
}

/** The reply-to address as stored: cleaned, never cut (one over the cap is refused instead). */
export const cleanEmail = (s: string | undefined) => cleanIssueText(s ?? '', Number.MAX_SAFE_INTEGER)
/** Whether the cleaned address can be stored: the pattern, and within the rules' 254 characters. */
export const emailOk = (s: string | undefined) => {
  const e = cleanEmail(s)
  return EMAIL_PATTERN.test(e) && Array.from(e).length <= ISSUE_LIMITS.email
}

/** The UTC day a ticket is filed under (the rules compare it with the server's date). */
export const issueDay = (ms: number) => new Date(ms).toISOString().slice(0, 10)

/** The ticket's document id. */
export const ticketId = (uid: string, day: string, slot: number) => `${uid}_${day}_${slot}`
/** The id of a thread an admin starts with `uid` at `ms`. */
export const adminThreadId = (uid: string, ms: number) => `${uid}_admin_${ms}`

/** `#{id}`: the ticket number in emails and the admin list. */
export const ticketNumber = (t: Pick<IssueTicket, 'id'>) => `#${t.id}`

/** The ticket fields written on submit (live `issueFields`; the store adds createdAt as server time). */
export function issueFields(uid: string, d: IssueDraft, day: string, slot: number): Record<string, string | number> {
  return {
    uid,
    day,
    slot,
    category: d.category,
    subject: cleanIssueText(d.subject, ISSUE_LIMITS.subject),
    body: cleanIssueText(d.body, ISSUE_LIMITS.body),
    contactMethod: d.contactMethod,
    ...(d.contactMethod === 'email' ? { email: cleanEmail(d.email) } : {}),
    status: 'open',
    device: (d.device ?? '').slice(0, 80),
    appVersion: (d.appVersion ?? '').slice(0, 40),
    plan: (d.plan ?? '').slice(0, 20),
  }
}

/** The fields of a thread an admin starts (rules validAdminTicket; the store adds the times). */
export const adminThreadFields = (uid: string, adminUid: string) => ({
  uid,
  initiatedBy: 'admin',
  createdBy: adminUid,
  category: 'other',
  subject: ADMIN_THREAD_SUBJECT,
  contactMethod: 'chat',
  status: 'in_progress',
})

/** Checks a draft before anything is written; throws the form's own words. */
export function checkDraft(d: IssueDraft): void {
  if (!cleanIssueText(d.subject, ISSUE_LIMITS.subject)) throw new IssueFailure('Add a short subject')
  if (!cleanIssueText(d.body, ISSUE_LIMITS.body)) throw new IssueFailure('Tell us what happened')
  if (d.contactMethod === 'email' && !emailOk(d.email)) throw new IssueFailure('Enter the address we should reply to')
}

const str = (v: unknown) => (typeof v === 'string' ? v : '')
const optStr = (v: unknown) => (typeof v === 'string' ? v : undefined)

/** A ticket from its document; `time` turns a stored time (Timestamp, Date or ISO) into ISO 8601. */
export function ticketFromDoc(id: string, d: Record<string, unknown>, time: (v: unknown) => string | undefined = (v) => optStr(v)): IssueTicket {
  const category = ISSUE_CATEGORIES.some((c) => c.id === d.category) ? (d.category as IssueCategory) : 'other'
  const status: IssueStatus = d.status === 'in_progress' ? 'in_progress' : d.status === 'closed' ? 'closed' : 'open'
  const t: IssueTicket = {
    id,
    uid: str(d.uid),
    category,
    subject: str(d.subject),
    body: str(d.body),
    contactMethod: d.contactMethod === 'email' ? 'email' : 'chat',
    status,
    device: str(d.device),
    appVersion: str(d.appVersion),
    plan: str(d.plan),
    fromSupport: d.initiatedBy === 'admin',
    removed: d.removed === true,
  }
  const opt = { email: optStr(d.email), createdAt: time(d.createdAt), closedAt: time(d.closedAt), lastAdminReplyAt: time(d.lastAdminReplyAt), lastSeenAt: time(d.lastSeenAt), closedByEmail: optStr(d.closedByEmail), removedBy: optStr(d.removedBy) }
  for (const [k, v] of Object.entries(opt)) if (v !== undefined) (t as unknown as Record<string, unknown>)[k] = v
  return t
}

/** An admin replied since the player last looked. */
export function isUnread(t: Pick<IssueTicket, 'lastAdminReplyAt' | 'lastSeenAt'>): boolean {
  if (!t.lastAdminReplyAt) return false
  return !t.lastSeenAt || Date.parse(t.lastSeenAt) < Date.parse(t.lastAdminReplyAt)
}

const ms = (iso?: string) => (iso ? Date.parse(iso) : 0)

/** Newest first (the player's list); the same second: the later slot first. */
export const newestFirst = (list: IssueTicket[]) => [...list].sort((a, b) => ms(b.createdAt) - ms(a.createdAt) || b.id.localeCompare(a.id))

/** Tickets oldest open first (open, then in progress), then closed newest first (live `sortTickets`). */
export function sortTickets(all: IssueTicket[]): IssueTicket[] {
  const rank = (t: IssueTicket) => (t.status === 'open' ? 0 : t.status === 'in_progress' ? 1 : 2)
  return [...all].sort((a, b) => rank(a) - rank(b) || (a.status === 'closed' ? ms(b.createdAt) - ms(a.createdAt) : ms(a.createdAt) - ms(b.createdAt)))
}

/** Ticket counts from a list (live `ticketCounts`; Firestore counts with queries). */
export function ticketCounts(all: IssueTicket[], nowMs: number): TicketCounts {
  const month = new Date(nowMs).toISOString().slice(0, 7)
  return {
    open: all.filter((t) => t.status === 'open').length,
    inProgress: all.filter((t) => t.status === 'in_progress').length,
    closed: all.filter((t) => t.status === 'closed').length,
    closedMonth: all.filter((t) => t.status === 'closed' && t.closedAt?.slice(0, 7) === month).length,
  }
}
