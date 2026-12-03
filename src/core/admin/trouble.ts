/**
 * Admin › Trouble makers (live trouble_makers.dart): accounts with several tickets, flagged
 * prompts or tries at something not allowed in the Health range, worst first. Pure.
 */
import type { IssueTicket } from '../tickets'
import { rangeContains, type HealthRange } from './health'
import { briefTag, type AbuseRow, type AccessAttempt, type UserBrief } from './model'

/** The most accounts the list shows (and the export holds). */
export const TROUBLE_ROW_CAP = 50
/** An account drops off once this long passes with nothing new (Show cleared brings it back). */
export const TROUBLE_CLEAR_MS = 7 * 86_400_000
export const MIN_FLAGS = 2
export const TICKET_STEP = { min: 1, max: 20 } as const

/** What a flag's category means ("Why: …"). */
export function flagReason(category: string): string {
  switch (category) {
    case 'abusive': case 'abuse': return 'abusive or hateful language'
    case 'injection': case 'prompt_injection': return 'tried to override the AI’s instructions'
    case 'sexual': return 'sexual content'
    case 'self_harm': case 'self-harm': return 'self-harm content'
    case 'spam': return 'spam'
    case 'pii': return 'shared private data'
    case 'offtopic': case 'off_topic': return 'off-topic requests'
    case '': return 'flagged prompts'
    default: return category.replace(/_/g, ' ')
  }
}

/** Who makes the list: `minTickets`+ tickets (default 6: more than 5), or (with `anyFlag`) 2+ flags, or any access attempt. */
export interface TroubleThreshold { minTickets: number; anyFlag: boolean }
export const STANDARD_THRESHOLD: TroubleThreshold = { minTickets: 6, anyFlag: true }
export const thresholdLabel = (t: TroubleThreshold) => `${t.minTickets}+ ticket${t.minTickets === 1 ? '' : 's'}${t.anyFlag ? `, ${MIN_FLAGS}+ flags` : ''} or an access attempt`

export interface TroubleMaker {
  uid: string
  tag: string
  email: string
  ticketsOpen: number
  tickets: number
  flags: number
  lastTicketAt?: string
  lastFlagAt?: string
  flagCategory: string
  flagSource: string
  attempts: number
  lastAttemptAt?: string
  attemptWhat: string
}
const ms = (t?: string) => (t ? Date.parse(t) || 0 : 0)
export const admits = (t: TroubleThreshold, m: TroubleMaker) => m.tickets >= t.minTickets || (t.anyFlag && m.flags >= MIN_FLAGS) || m.attempts > 0
export const lastIssueAt = (m: TroubleMaker) => Math.max(ms(m.lastTicketAt), ms(m.lastFlagAt), ms(m.lastAttemptAt))
export const clearedAt = (m: TroubleMaker, now: number) => { const l = lastIssueAt(m); return l > 0 && now - l > TROUBLE_CLEAR_MS }
/** "7 tickets", "2 flags", "1 access attempt". */
export const reasons = (t: TroubleThreshold, m: TroubleMaker) => [
  ...(m.tickets >= t.minTickets ? [`${m.tickets} tickets`] : []),
  ...(t.anyFlag && m.flags >= MIN_FLAGS ? [`${m.flags} flags`] : []),
  ...(m.attempts > 0 ? [`${m.attempts} access attempt${m.attempts === 1 ? '' : 's'}`] : []),
]
export const named = (m: TroubleMaker, b?: UserBrief): TroubleMaker => (b ? { ...m, tag: briefTag(b), email: m.email || b.email } : m)

/** Every account with a ticket, a flag or an access attempt in `range`, worst first (live `rankTroubleMakers`). */
export function rankTroubleMakers(range: HealthRange, tickets: IssueTicket[], flagged: AbuseRow[], attempts: AccessAttempt[] = [], briefs: Record<string, UserBrief> = {}): TroubleMaker[] {
  const byUid = new Map<string, IssueTicket[]>()
  for (const t of tickets) if (t.uid && rangeContains(range, t.createdAt)) byUid.set(t.uid, [...(byUid.get(t.uid) ?? []), t])
  const flags = new Map(flagged.filter((r) => r.uid && rangeContains(range, r.at)).map((r) => [r.uid, r]))
  const tries = new Map(attempts.filter((a) => a.uid && rangeContains(range, a.lastAt)).map((a) => [a.uid, a]))
  const out = [...new Set([...byUid.keys(), ...flags.keys(), ...tries.keys()])].map((uid) => {
    const ts = [...(byUid.get(uid) ?? [])].sort((a, b) => ms(b.createdAt) - ms(a.createdAt))
    const f = flags.get(uid)
    const a = tries.get(uid)
    return named({
      uid, tag: '', email: ts.map((t) => t.email ?? '').find(Boolean) ?? '', ticketsOpen: ts.filter((t) => t.status !== 'closed').length, tickets: ts.length,
      flags: f ? Math.max(1, f.flags) : 0, lastTicketAt: ts[0]?.createdAt, lastFlagAt: f?.at, flagCategory: f?.category ?? '', flagSource: f?.source ?? '',
      attempts: a?.count ?? 0, lastAttemptAt: a?.lastAt, attemptWhat: a?.what ?? '',
    }, briefs[uid])
  })
  return out.sort((a, b) => b.attempts - a.attempts || b.tickets - a.tickets || b.flags - a.flags || ms(b.lastTicketAt) - ms(a.lastTicketAt) || a.uid.localeCompare(b.uid))
}

/** The list as shown (for the Health Export). */
export interface TroubleReport { range: HealthRange; threshold: TroubleThreshold & { label: string }; rows: TroubleMaker[]; partial: boolean; cleared: number }
