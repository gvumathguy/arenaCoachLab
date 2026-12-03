/**
 * The Admin page on live's backend (live admin_service.dart `FirestoreAdminService`,
 * blocked_users.dart `FirestoreBlockedUsers`, presence_service.dart's admin read): count()
 * queries and lists of live's collections, live's callables (`setBlocked`, `findPlayer`,
 * `listUsers`) and the Realtime Database `status/` node. Loaded with the rest of the Firebase
 * code, only when `CONFIG.backend` is on; emulator only (firebaseConfig.ts). The rules do the
 * gating (admins only), as live.
 *
 * Never posts to Discord or sends email: the error-alert and ladder webhook settings are only
 * stored (live's server functions read them; on the emulators there are none).
 */
import { FirebaseError } from 'firebase/app'
import type { Auth } from 'firebase/auth'
import { onValue, ref, type Database } from 'firebase/database'
import {
  Timestamp, collection, collectionGroup, deleteField, doc, documentId, getCountFromServer, getDoc, getDocs, limit as qLimit, onSnapshot, orderBy, query, serverTimestamp, setDoc,
  startAfter, updateDoc, where, writeBatch, type DocumentData, type Firestore, type Query, type QueryDocumentSnapshot, type QueryConstraint,
} from 'firebase/firestore'
import { httpsCallable, type Functions } from 'firebase/functions'
import {
  ACCOUNTS_PAGE, ADMIN_LIST_DOC, MAX_SUMMARIES, PLAN_PRODUCTS, adminDocMatches, adminNamesMatch, compPlanOf, monitoringFrom, onlineFromStatus, safe, userBrief,
  type AbuseRow, type CompInfo, type AccountRow, type AdminData, type BlockedInfo, type Broadcast, type ErrorReport, type LiveIssue,
} from '../../admin/model'
import { HEALTH_MAX_PAGE, crashIssueFrom, type CrashIssueDoc, type HealthRange } from '../../admin/health'
import { ticketFromDoc } from '../../tickets'
import { blockedListLimit, type AdminService } from '../adminService'

const H = 3_600_000
const D = 24 * H
/** How many of the newest of each the live listeners watch (live `liveIssueWindow`). */
const LIVE_WINDOW = 20
const SUMMARY_PAGE = 500

/** A stored time (Timestamp, ms, ISO string) as ISO 8601. */
export function isoTime(v: unknown): string | undefined {
  if (v instanceof Timestamp) return v.toDate().toISOString()
  if (typeof v === 'number' && Number.isFinite(v)) return new Date(v).toISOString()
  if (typeof v === 'string' && Number.isFinite(Date.parse(v))) return new Date(v).toISOString()
  return undefined
}
const str = (v: unknown, fallback = '') => (typeof v === 'string' ? v : fallback)
const num = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) ? v : 0)

export const errorReportFrom = (id: string, d: DocumentData): ErrorReport => ({
  id, uid: str(d.uid), message: str(d.message, 'Unknown error'), stack: str(d.stack), source: str(d.source), platform: str(d.platform), appVersion: str(d.appVersion), section: str(d.section), createdAt: isoTime(d.createdAt),
})
const abuseFrom = (uid: string, d: DocumentData): AbuseRow => ({ uid, category: str(d.lastCategory, 'other'), source: str(d.lastSource, 'coach'), at: isoTime(d.lastFlagAt), flags: Math.floor(num(d.flags)) })

/** Whether this account is an admin (live `isAdmin`): a verified email on the Admins list, or admins/{uid} with that email. Each read is refused unless it lets the account in. */
export async function checkAdmin(db: Firestore, u: { uid: string; email?: string; emailVerified: boolean; anonymous: boolean }): Promise<boolean> {
  if (!u.email || u.anonymous || !u.emailVerified) return false
  try {
    const list = await getDoc(doc(db, ADMIN_LIST_DOC))
    if (list.exists() && adminNamesMatch(list.data().Names, u.email)) return true
  } catch {
    /* not on the list (the rules refuse the read) */
  }
  try {
    const own = await getDoc(doc(db, 'admins', u.uid))
    return own.exists() && adminDocMatches(own.data(), u.email)
  } catch {
    return false
  }
}

/** users/{uid} docs' complimentary plans (anything but the two plans: free). */
function compFrom(docs: QueryDocumentSnapshot[]): Record<string, CompInfo> {
  const out: Record<string, CompInfo> = {}
  for (const d of docs) {
    const plan = compPlanOf(d.data().compPlan)
    if (plan) out[d.id] = { plan, by: str(d.data().compBy), at: isoTime(d.data().compAt) }
  }
  return out
}

export function createFirestoreAdmin(db: Firestore, auth: Auth, functions: Functions, rtdb: Database, now: () => number = Date.now): AdminService {
  const me = () => {
    const u = auth.currentUser
    if (!u) throw new Error('Sign in first.')
    return u.uid
  }
  const safeRun = async <T>(p: Promise<T>): Promise<T | undefined> => {
    try {
      return await p
    } catch {
      return undefined
    }
  }
  const count = (q: Query) => safeRun(getCountFromServer(q).then((s) => s.data().count))
  const ranged = (field: string, r: HealthRange): QueryConstraint[] => [where(field, '>=', Timestamp.fromMillis(r.start ?? 0)), ...(r.end != null ? [where(field, '<', Timestamp.fromMillis(r.end))] : [])]
  const crashes = (r: HealthRange) => query(collection(db, 'errorReports'), ...ranged('createdAt', r))
  const flagged = (r: HealthRange) => query(collectionGroup(db, 'coachUsage'), ...ranged('lastFlagAt', r))
  async function page<T>(q: Query, field: string, n = 50, cursor: unknown, map: (d: QueryDocumentSnapshot) => T) {
    const size = Math.min(Math.max(1, n), HEALTH_MAX_PAGE)
    const parts: QueryConstraint[] = [orderBy(field, 'desc'), qLimit(size)]
    if (cursor) parts.push(startAfter(cursor))
    const snap = await getDocs(query(q, ...parts))
    return { items: snap.docs.map(map), cursor: snap.docs.length < size ? undefined : snap.docs[snap.docs.length - 1] }
  }
  /** Documents by id, 30 a query (Firestore's `in` limit). */
  async function byIds(path: string, ids: string[]) {
    const list = [...new Set(ids.filter(Boolean))]
    const out: QueryDocumentSnapshot[] = []
    for (let i = 0; i < list.length; i += 30) out.push(...(await getDocs(query(collection(db, path), where(documentId(), 'in', list.slice(i, i + 30))))).docs)
    return out
  }
  const call = async <T>(name: string, data: unknown): Promise<T> => (await httpsCallable(functions, name)(data)).data as T

  return {
    async load(): Promise<AdminData> {
      const t = now()
      const ago = (ms: number) => Timestamp.fromMillis(t - ms)
      const d0 = new Date(t)
      const dayStart = Date.UTC(d0.getUTCFullYear(), d0.getUTCMonth(), d0.getUTCDate())
      const monthStart = Date.UTC(d0.getUTCFullYear(), d0.getUTCMonth(), 1)
      const isoAgo = (ms: number) => new Date(t - ms).toISOString()
      const dayAgo = (days: number) => new Date(t - days * D).toISOString().slice(0, 10)
      const users = collection(db, 'users'), presence = collection(db, 'presence'), errors = collection(db, 'errorReports')
      const matches = collectionGroup(db, 'arenaMatches'), safety = collectionGroup(db, 'coachUsage'), analytics = collection(db, 'analyticsDays')
      const plans: [string, Query, string][] = [
        ['AdFree', query(users, where('isAdFree', '==', true), where('adFreeProductId', '==', PLAN_PRODUCTS.adFree)), 'adFree'],
        ['Overlay', query(users, where('isLimitedOverlay', '==', true)), 'limitedOverlay'],
        ['Coach', query(users, where('isCoach', '==', true), where('coachProductId', '==', PLAN_PRODUCTS.coach)), 'coach'],
        ['Yearly', query(users, where('isExportPack', '==', true)), 'exportPack'],
      ]
      const queries: Record<string, Query> = {
        onlineNow: query(presence, where('lastActiveAt', '>=', ago(6 * 60_000))),
        today: query(presence, where('lastSeenAt', '>=', Timestamp.fromMillis(dayStart))),
        week: query(presence, where('lastSeenAt', '>=', ago(7 * D))),
        month: query(presence, where('lastSeenAt', '>=', Timestamp.fromMillis(monthStart))),
        everSeen: presence,
        registered: users,
        newThisMonth: query(users, where('createdAt', '>=', new Date(monthStart).toISOString())),
        withGames: query(users, where('archiveMatchCount', '>', 0)),
        gamesHour: query(matches, where('savedAt', '>=', isoAgo(H))),
        gamesToday: query(matches, where('savedAt', '>=', new Date(dayStart).toISOString())),
        gamesWeek: query(matches, where('savedAt', '>=', isoAgo(7 * D))),
        gamesMonth: query(matches, where('savedAt', '>=', isoAgo(30 * D))),
        gamesAll: query(matches, where('savedAt', '>=', '')),
        errorsHour: query(errors, where('createdAt', '>=', ago(H))),
        errors24h: query(errors, where('createdAt', '>=', ago(D))),
        errorsWeek: query(errors, where('createdAt', '>=', ago(7 * D))),
        ...Object.fromEntries(plans.flatMap(([k, q, prefix]) => [[`subs${k}`, q], [`cancel${k}`, query(q, where(`${prefix}WillRenew`, '==', false))]])),
        trialsStarted: query(users, where('trial.startedAt', '>=', Timestamp.fromMillis(0))),
        trialsActive: query(users, where('trial.endsAt', '>', Timestamp.fromMillis(t))),
        abuse24h: query(safety, where('lastFlagAt', '>=', ago(D))),
        abuse7d: query(safety, where('lastFlagAt', '>=', ago(7 * D))),
        abuse30d: query(safety, where('lastFlagAt', '>=', ago(30 * D))),
        visitorsWeek: query(presence, where('lastSeenAt', '>=', ago(7 * D))),
        visitorsMonth: query(presence, where('lastSeenAt', '>=', ago(30 * D))),
        visitorDaysWeek: query(analytics, where('day', '>', dayAgo(7))),
        visitorDaysMonth: query(analytics, where('day', '>', dayAgo(30))),
        visitorDaysAll: analytics,
      }
      const keys = Object.keys(queries)
      const [counts, stats] = await Promise.all([Promise.all(keys.map((k) => count(queries[k]))), safeRun(getDocs(collection(db, 'adminStats')))])
      const live: Record<string, number> = {}
      keys.forEach((k, i) => { if (counts[i] != null) live[k] = counts[i]! })
      return { stats: Object.fromEntries((stats?.docs ?? []).map((d) => [d.id, d.data()])), live, loadedAt: new Date(now()).toISOString() }
    },

    watchBroadcast(on) {
      return onSnapshot(doc(db, 'broadcast', 'current'), (s) => {
        const d = s.data()
        const at = d?.sentAt
        if (!d || typeof d.message !== 'string' || !d.message || !(at instanceof Timestamp)) return on(null)
        on({ id: String(d.id || at.toMillis()), message: d.message, sentAt: at.toDate().toISOString() } satisfies Broadcast)
      }, () => on(null))
    },
    sendBroadcast: (message) => setDoc(doc(db, 'broadcast', 'current'), { id: String(now() * 1000), message: message.trim().slice(0, 280), sentAt: serverTimestamp() }),
    clearBroadcast: () => setDoc(doc(db, 'broadcast', 'current'), { message: '', sentAt: serverTimestamp(), id: '' }),
    forceSignOut: (uid) => updateDoc(doc(db, 'users', uid), { forceSignOutAt: serverTimestamp() }),

    watchIssues(on) {
      const offs: (() => void)[] = []
      const watch = (q: Query, issue: (d: QueryDocumentSnapshot) => LiveIssue | null) => {
        let first = true
        offs.push(onSnapshot(query(q, qLimit(LIVE_WINDOW)), (snap) => {
          if (first) { first = false; return } // the baseline: what the page already loaded
          for (const c of snap.docChanges()) {
            if (c.type === 'removed') continue
            const i = issue(c.doc)
            if (i) on(i)
          }
        }, () => {}))
      }
      watch(query(collection(db, 'supportTickets'), orderBy('createdAt', 'desc')), (d) => ({ kind: 'ticket', id: d.id, label: `New ticket: ${safe(d.data().subject, 60)}` }))
      watch(query(collection(db, 'errorReports'), orderBy('createdAt', 'desc')), (d) => ({ kind: 'crash', id: d.id, label: `New crash: ${safe(d.data().message, 60)}` }))
      watch(query(collectionGroup(db, 'coachUsage'), orderBy('lastFlagAt', 'desc')), (d) => {
        const uid = d.ref.parent.parent?.id
        return uid && d.id === 'safety' ? { kind: 'flag', id: uid, label: `New safety flag: ${safe(d.data().lastCategory, 40)}` } : null
      })
      return () => offs.forEach((f) => f())
    },
    watchOnline(on, onError) {
      return onValue(ref(rtdb, 'status'), (s) => on(onlineFromStatus(s.val(), now())), (e) => onError?.(e))
    },

    async countHealth(r) {
      const [c, f] = await Promise.all([count(crashes(r)), count(flagged(r))])
      return { crashes: c, flagged: f }
    },
    crashPage: (r, n, cursor) => page(crashes(r), 'createdAt', n, cursor, (d) => errorReportFrom(d.id, d.data())),
    flaggedPage: (r, n, cursor) => page(flagged(r), 'lastFlagAt', n, cursor, (d) => abuseFrom(d.ref.parent.parent?.id ?? '', d.data())),
    async ticketsInRange(r) {
      const snap = await getDocs(query(collection(db, 'supportTickets'), ...ranged('createdAt', r), orderBy('createdAt', 'desc'), qLimit(HEALTH_MAX_PAGE)))
      return { tickets: snap.docs.map((d) => ticketFromDoc(d.id, d.data(), isoTime)), partial: snap.docs.length >= HEALTH_MAX_PAGE }
    },
    async accessAttempts(r) {
      try {
        const snap = await getDocs(query(collection(db, 'accessAttempts'), ...ranged('lastAt', r), qLimit(HEALTH_MAX_PAGE)))
        return snap.docs.map((d) => ({ uid: d.id, count: Math.floor(num(d.data().count)), lastAt: isoTime(d.data().lastAt), what: str(d.data().lastWhat) }))
      } catch {
        return [] // not deployed yet, or no index: the list works without them
      }
    },
    async userBriefs(uids) {
      return Object.fromEntries((await byIds('users', uids)).map((d) => [d.id, userBrief(d.id, d.data())]))
    },
    async crashIssues(fps) {
      return Object.fromEntries((await byIds('crashIssues', fps)).map((d) => [d.id, crashIssueFrom(d.data(), isoTime)]))
    },
    async saveCrashIssues(docs: Record<string, CrashIssueDoc>) {
      const by = me()
      const entries = Object.entries(docs)
      if (!entries.length) return
      const batch = writeBatch(db)
      for (const [fp, d] of entries) batch.set(doc(db, 'crashIssues', fp), { state: d.state, note: d.note.slice(0, 1000), closedBuild: d.closedBuild.slice(0, 40), regressed: d.regressed, updatedAt: serverTimestamp(), updatedBy: by }, { merge: true })
      await batch.commit()
    },
    async errorMonitoring() {
      const [a, b] = await Promise.all([getDoc(doc(db, 'appSettings', 'errorMonitoring')), getDoc(doc(db, 'adminSettings', 'errorAlerts'))])
      const t = b.data()
      return { settings: { ...monitoringFrom(a.data()), updatedAt: isoTime(a.data()?.updatedAt) }, targets: { discordWebhook: str(t?.discordWebhook), email: str(t?.email) } }
    },
    async saveErrorMonitoring(s, t) {
      const stamp = { updatedAt: serverTimestamp(), updatedBy: me() }
      const batch = writeBatch(db)
      batch.set(doc(db, 'appSettings', 'errorMonitoring'), { enabled: s.enabled, sampleRate: Math.round(s.sampleRate), alertDiscord: s.alertDiscord, alertEmail: s.alertEmail, ...stamp })
      batch.set(doc(db, 'adminSettings', 'errorAlerts'), { discordWebhook: t.discordWebhook.trim(), email: t.email.trim(), ...stamp })
      await batch.commit()
    },
    async ladderWebhooks() {
      const d = (await getDoc(doc(db, 'adminSettings', 'ladderResults'))).data()
      return { results: str(d?.discordWebhook), created: str(d?.newLaddersWebhook) }
    },
    saveLadderWebhooks: (h) => setDoc(doc(db, 'adminSettings', 'ladderResults'), { discordWebhook: h.results.trim(), newLaddersWebhook: h.created.trim(), updatedAt: serverTimestamp(), updatedBy: me() }),
    async playerSummaries() {
      // Ordered by document path: needs no index, and pages resume after the last doc.
      const base = query(collectionGroup(db, 'stats'), orderBy(documentId()))
      const docs: Record<string, unknown>[] = []
      const uids: string[] = []
      let reads = 0, read = 0
      let after: QueryDocumentSnapshot | undefined
      while (read < MAX_SUMMARIES) {
        const snap = await getDocs(query(base, ...(after ? [startAfter(after)] : []), qLimit(Math.min(SUMMARY_PAGE, MAX_SUMMARIES - read))))
        reads += snap.docs.length || 1
        read += snap.docs.length
        for (const d of snap.docs) if (d.id === 'summary' && typeof d.data().v === 'number') { docs.push(d.data()); uids.push(d.ref.parent.parent?.id ?? '') }
        if (snap.docs.length < SUMMARY_PAGE) return { docs, reads, truncated: false, uids }
        after = snap.docs[snap.docs.length - 1]
      }
      return { docs, reads, truncated: true, uids }
    },
    async overlayDrafts() {
      const snap = await getDocs(query(collectionGroup(db, 'overlayDrafts'), orderBy(documentId()), qLimit(2000)))
      return snap.docs.map((d) => [d.ref.parent.parent?.id ?? '', d.data()] as [string, Record<string, unknown>])
    },
    async blockedList() {
      const snap = await getDocs(query(collection(db, 'blocked'), orderBy('blockedAt', 'desc'), qLimit(blockedListLimit)))
      return snap.docs.map((d): BlockedInfo => {
        const x = d.data()
        const email = x.email && typeof x.email === 'object' ? (x.email as Record<string, unknown>) : undefined
        return { uid: d.id, blockedAt: isoTime(x.blockedAt), blockedBy: str(x.blockedBy), reason: str(x.reason), emailStatus: email ? str(email.status) : undefined, emailReason: email ? str(email.reason) : undefined }
      })
    },
    async setBlocked(uid, blocked, reason = '') {
      const by = me()
      if (blocked && uid === by) throw new Error('An admin can’t block their own account.')
      const r = reason.trim().slice(0, 500)
      try {
        await call('setBlocked', { uid, blocked, ...(r ? { reason: r } : {}) })
      } catch (e) {
        // Not deployed (live's fallback): a block writes blocked/{uid} itself (signed out, sign-in not disabled); an unblock needs the function.
        if (!(e instanceof FirebaseError) || !['functions/not-found', 'functions/unimplemented'].includes(e.code)) throw e
        if (!blocked) throw new Error('the server didn’t respond, so their sign-in is still disabled and they stay blocked. Try again in a minute.')
        await setDoc(doc(db, 'blocked', uid), { blockedAt: serverTimestamp(), blockedBy: by, ...(r ? { reason: r } : {}) })
      }
    },
    async findPlayer(email) {
      const r = await call<{ found: boolean; uid?: string; email?: string; name?: string; disabled?: boolean }>('findPlayer', { email: email.trim() })
      return r.found && r.uid ? { uid: r.uid, email: str(r.email), name: str(r.name), disabled: r.disabled === true } : null
    },
    async compPlans(uids) {
      return compFrom(await byIds('users', uids))
    },
    async compAccounts() {
      return compFrom((await getDocs(query(collection(db, 'users'), where('compPlan', 'in', ['pro', 'pro_coach'])))).docs)
    },
    async setCompPlan(uid, plan) {
      const by = me()
      if (plan !== null && !compPlanOf(plan)) throw new Error('Unknown plan.')
      // All three set, or all three removed (back to free): the rules refuse anything in between.
      // (Admins can't get users/{uid}, only query it: compPlans and compAccounts read through queries.)
      await updateDoc(doc(db, 'users', uid), plan ? { compPlan: plan, compBy: by, compAt: serverTimestamp() } : { compPlan: deleteField(), compBy: deleteField(), compAt: deleteField() })
    },
    async listAccounts(pageToken, n = ACCOUNTS_PAGE) {
      const r = await call<{ users: Record<string, unknown>[]; pageToken: string | null }>('listUsers', { limit: n, ...(pageToken ? { pageToken } : {}) })
      const accounts = (r.users ?? []).map((u): AccountRow => ({ uid: str(u.uid), email: str(u.email), name: str(u.name), created: str(u.created) || undefined, lastSignIn: str(u.lastSignIn) || undefined, providers: Array.isArray(u.providers) ? u.providers.map(String) : [], disabled: u.disabled === true }))
      return { accounts, next: r.pageToken ?? undefined }
    },
  }
}
