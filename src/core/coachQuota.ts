import { COACH_WEEKLY, TRIAL } from './billing/products'

/** How many Coach questions the account gets, and per what period (UTC, as the live server counts). */
export interface CoachAllowance {
  limit: number
  period: 'day' | 'week'
  label: string
}

export function coachAllowance(b: { has(e: 'coach' | 'pro'): boolean; trialActive(): boolean; state(): { products: string[] }; offersPurchases(): boolean; complimentary?(): boolean }): CoachAllowance {
  // Complimentary access (Free Users): everything as if bought, so the top plan's allowance.
  if (b.complimentary?.()) return { limit: COACH_WEEKLY.proCoach, period: 'week', label: `Complimentary: ${COACH_WEEKLY.proCoach} questions a week` }
  // Signed out counts as free: the first question signs the visitor in as a guest.
  if (!b.offersPurchases()) return { limit: COACH_WEEKLY.free, period: 'week', label: `Free: ${COACH_WEEKLY.free} questions a week` }
  const p = b.state().products
  if (p.some((id) => id === 'mtgac_all_yearly' || id.startsWith('mtgac_procoach_'))) return { limit: COACH_WEEKLY.proCoach, period: 'week', label: `Pro + Coach: ${COACH_WEEKLY.proCoach} questions a week` }
  if (b.has('coach')) return { limit: COACH_WEEKLY.coach, period: 'week', label: `AI Coach: ${COACH_WEEKLY.coach} questions a week` }
  if (b.trialActive()) return { limit: TRIAL.coachQuestionsPerDay, period: 'day', label: `Free trial: ${TRIAL.coachQuestionsPerDay} questions a day` }
  if (b.has('pro')) return { limit: COACH_WEEKLY.pro, period: 'week', label: `Pro: ${COACH_WEEKLY.pro} questions a week` }
  return { limit: COACH_WEEKLY.free, period: 'week', label: `Free: ${COACH_WEEKLY.free} questions a week` }
}

/** The UTC day (`2026-12-01`) or ISO week (`2026-W49`) a time falls in. */
export function periodKey(period: 'day' | 'week', ms: number): string {
  const d = new Date(ms)
  if (period === 'day') return d.toISOString().slice(0, 10)
  const t = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()))
  const day = t.getUTCDay() || 7
  t.setUTCDate(t.getUTCDate() + 4 - day)
  const yearStart = Date.UTC(t.getUTCFullYear(), 0, 1)
  const week = Math.ceil(((t.getTime() - yearStart) / 86_400_000 + 1) / 7)
  return `${t.getUTCFullYear()}-W${String(week).padStart(2, '0')}`
}

/** Questions used per account and period, kept in this browser (live: Firestore, written only by the server). */
export class CoachUsage {
  private readonly clock: () => number
  constructor(clock: () => number = Date.now) {
    this.clock = clock
  }
  private key(uid: string, period: 'day' | 'week') {
    return `acl-coach-usage-${uid}-${periodKey(period, this.clock())}`
  }
  used(uid: string, period: 'day' | 'week'): number {
    try {
      return Number(localStorage.getItem(this.key(uid, period)) ?? 0)
    } catch {
      return 0
    }
  }
  add(uid: string, period: 'day' | 'week') {
    try {
      localStorage.setItem(this.key(uid, period), String(this.used(uid, period) + 1))
    } catch {
      /* not counted */
    }
  }
  /** A failed answer gives the question back (as the live function refunds). */
  refund(uid: string, period: 'day' | 'week') {
    try {
      localStorage.setItem(this.key(uid, period), String(Math.max(0, this.used(uid, period) - 1)))
    } catch {
      /* fine */
    }
  }
}

const ABUSE = /\b(kill yourself|kys|retard|n[i1]gg|f[a@]gg?ot)\b/i
/** The live Coach refuses abuse before it reaches the model; this mirrors that with a short word list. */
export function safetyCheck(text: string): 'ok' | 'refused' {
  return ABUSE.test(text) ? 'refused' : 'ok'
}

/**
 * Control characters; text-direction marks, overrides and isolates (a name
 * must not reorder the words around it); zero-width characters (text must not
 * hide inside other text). The joiners U+200C and U+200D are kept: emoji and several scripts need them.
 */
// eslint-disable-next-line no-control-regex, no-misleading-character-class
const UNSAFE = /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F\u200B\u200E\u200F\u202A-\u202E\u2060\u2066-\u2069\uFEFF]/g

/** Strips those characters and caps length, before display or storage: the one cleaner for free text. */
export function sanitize(text: string, max = 2000): string {
  return text.replace(UNSAFE, '').slice(0, max)
}
