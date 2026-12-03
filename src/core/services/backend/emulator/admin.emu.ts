/**
 * The Admin page's real service on the Firebase emulators (demo project), against copies of the
 * live rules (backend/firestore.rules, backend/database.rules.json) and the test-only stand-ins
 * of live's setBlocked, findPlayer and listUsers (backend/functions). Run with `npm run test:emulator`.
 */
import { readFileSync } from 'node:fs'
import { FirebaseError } from 'firebase/app'
import { createUserWithEmailAndPassword, getAuth, signInWithEmailAndPassword, signOut } from 'firebase/auth'
import { getDatabase, ref, serverTimestamp as rtdbTime, set } from 'firebase/database'
import { deleteField, doc, getDoc, serverTimestamp, setDoc, updateDoc } from 'firebase/firestore'
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest'
import { startBackend, type StartedBackend } from '../firebaseBackend'
import { checkAdmin } from '../firestoreAdmin'
import { EMULATOR_PROJECT } from '../firebaseConfig'
import { adminEmailKey, type Broadcast, type OnlineUser } from '../../../admin/model'
import { presetRange } from '../../../admin/health'

const HOST = (process.env.FIRESTORE_EMULATOR_HOST ?? '127.0.0.1:8080').split(':')[0]
const NS = `${EMULATOR_PROJECT}-default-rtdb`
let n = 0
const started: StartedBackend[] = []
const device = () => { const b = startBackend({ target: 'emulator', host: HOST, name: `admin-${++n}` }); started.push(b); return b }

async function wipe() {
  await fetch(`http://${HOST}:8080/emulator/v1/projects/${EMULATOR_PROJECT}/databases/(default)/documents`, { method: 'DELETE' })
  await fetch(`http://${HOST}:9099/emulator/v1/projects/${EMULATOR_PROJECT}/accounts`, { method: 'DELETE' })
  await fetch(`http://${HOST}:9000/.json?ns=${NS}`, { method: 'PUT', headers: { Authorization: 'Bearer owner' }, body: 'null' })
}
type Field = { stringValue: string } | { integerValue: string } | { timestampValue: string } | { booleanValue: boolean } | { mapValue: { fields: Record<string, Field> } } | { arrayValue: { values: Field[] } }
/** Writes a document as the server would (the owner token skips the rules). */
async function asServer(path: string, fields: Record<string, Field>) {
  const res = await fetch(`http://${HOST}:8080/v1/projects/${EMULATOR_PROJECT}/databases/(default)/documents/${path}`, { method: 'PATCH', headers: { Authorization: 'Bearer owner', 'Content-Type': 'application/json' }, body: JSON.stringify({ fields }) })
  if (!res.ok) throw new Error(`seeding ${path} failed: ${res.status}`)
}
const S = (v: string): Field => ({ stringValue: v })
const T = (ms: number): Field => ({ timestampValue: new Date(ms).toISOString() })
const I = (v: number): Field => ({ integerValue: String(v) })
const denied = async (p: Promise<unknown>) => { await expect(p).rejects.toSatisfy((e) => e instanceof FirebaseError && /permission-denied|PERMISSION_DENIED/i.test(`${e.code} ${e.message}`)) }

async function verify(uid: string) {
  const res = await fetch(`http://${HOST}:9099/identitytoolkit.googleapis.com/v1/projects/${EMULATOR_PROJECT}/accounts:update`, { method: 'POST', headers: { Authorization: 'Bearer owner', 'Content-Type': 'application/json' }, body: JSON.stringify({ localId: uid, emailVerified: true }) })
  if (!res.ok) throw new Error('verifying failed')
}
async function player(email: string, opts: { verified?: boolean } = {}) {
  const b = device()
  const cred = await createUserWithEmailAndPassword(getAuth(b.app), email, 'secret-one')
  await setDoc(doc(b.db, 'users', cred.user.uid), { displayName: email, createdAt: new Date().toISOString() }, { merge: true })
  if (opts.verified) {
    await verify(cred.user.uid)
    await signInWithEmailAndPassword(getAuth(b.app), email, 'secret-one')
    await getAuth(b.app).currentUser?.getIdToken(true)
  }
  return { b, uid: cred.user.uid, admin: b.admin }
}
/** An admin through the Admins list (John's form), mirrored into the Realtime Database's adminEmails as live's adminListMirror does. */
async function admin(email = 'boss@example.com') {
  await asServer('Admins/UROaVjVFusA60yPL0jQA', { Names: { arrayValue: { values: [S(email)] } } })
  await fetch(`http://${HOST}:9000/adminEmails/${encodeURIComponent(adminEmailKey(email))}.json?ns=${NS}`, { method: 'PUT', headers: { Authorization: 'Bearer owner' }, body: 'true' })
  return player(email, { verified: true })
}
function until<T>(watch: (on: (v: T) => void) => () => void, ok: (v: T) => boolean): Promise<T> {
  return new Promise((resolve) => {
    let off: (() => void) | undefined
    let hit = false
    off = watch((v) => { if (!ok(v) || hit) return; hit = true; off?.(); resolve(v) })
    if (hit) off()
  })
}

beforeAll(async () => {
  const up = await fetch(`http://${HOST}:8080/`).then((r) => r.ok, () => false)
  if (!up) throw new Error('The Firestore emulator is not running. Use `npm run test:emulator`.')
  // The copy of live's Realtime Database rules, loaded here: the firebase CLI uploads rules through
  // HTTPS_PROXY when one is set (it ignores NO_PROXY), which fails behind a proxy.
  const rules = readFileSync(new URL('../../../../../backend/database.rules.json', import.meta.url), 'utf8')
  const res = await fetch(`http://${HOST}:9000/.settings/rules.json?ns=${NS}`, { method: 'PUT', headers: { Authorization: 'Bearer owner' }, body: rules })
  if (!res.ok) throw new Error(`loading the Realtime Database rules failed: ${res.status}`)
  await wipe()
})
afterEach(async () => {
  await Promise.all(started.splice(0).map((b) => b.stop()))
  await wipe()
})
afterAll(wipe)

describe('who is an admin (live rules)', () => {
  it('a verified email on the Admins list, or admins/{uid} with that email; nobody else', async () => {
    const a = await admin()
    const u = getAuth(a.b.app).currentUser!
    expect(await checkAdmin(a.b.db, { uid: u.uid, email: u.email!, emailVerified: true, anonymous: false })).toBe(true)
    const legacy = await player('old@example.com', { verified: true })
    await asServer(`admins/${legacy.uid}`, { email: S('old@example.com') })
    expect(await checkAdmin(legacy.b.db, { uid: legacy.uid, email: 'old@example.com', emailVerified: true, anonymous: false })).toBe(true)
    const p = await player('p@example.com', { verified: true })
    expect(await checkAdmin(p.b.db, { uid: p.uid, email: 'p@example.com', emailVerified: true, anonymous: false })).toBe(false)
    // An unverified account on the list is not an admin.
    await asServer('Admins/UROaVjVFusA60yPL0jQA', { Names: { arrayValue: { values: [S('boss@example.com'), S('new@example.com')] } } })
    const unv = await player('new@example.com')
    expect(await checkAdmin(unv.b.db, { uid: unv.uid, email: 'new@example.com', emailVerified: false, anonymous: false })).toBe(false)
  })

  it('the sign-in turns the admin flag on for an admin (BackendAuthService through the gateway)', async () => {
    const a = await admin()
    const u = a.b.auth.current()!
    expect(await a.b.auth.isAdmin!(u)).toBe(true)
  })
})

describe('the Operations tab', () => {
  it('counts with live’s queries and reads adminStats; a player gets nothing', async () => {
    const a = await admin()
    const p = await player('p@example.com')
    const now = Date.now()
    await asServer(`presence/${p.uid}`, { lastActiveAt: T(now - 60_000), lastSeenAt: T(now - 60_000) })
    await asServer('errorReports/e1', { uid: S(p.uid), message: S('TypeError: x'), source: S('zone'), createdAt: T(now - 10 * 60_000) })
    await asServer(`users/${p.uid}/arenaMatches/m1`, { savedAt: S(new Date(now - 5 * 60_000).toISOString()) })
    await asServer('adminStats/users', { updatedAtMs: I(now), registered: I(2) })
    const d = await a.admin.load()
    expect(d.live).toMatchObject({ registered: 2, onlineNow: 1, today: 1, everSeen: 1, errorsHour: 1, errors24h: 1, gamesHour: 1, gamesAll: 1 })
    expect(d.stats.users).toMatchObject({ registered: 2 })
    const none = await p.admin.load()
    expect(none.live).toEqual({})
    expect(none.stats).toEqual({})
  })

  it('broadcast: an admin sends and takes it down, players see it live, a player can’t send', async () => {
    const a = await admin()
    const p = await player('p@example.com')
    await a.admin.sendBroadcast('Maintenance at 18:00 UTC')
    const seen = await until<Broadcast | null>((on) => p.admin.watchBroadcast(on), (b) => b?.message === 'Maintenance at 18:00 UTC')
    expect(seen?.id).toBeTruthy()
    await denied(p.admin.sendBroadcast('hi everyone'))
    await a.admin.clearBroadcast()
    expect(await until<Broadcast | null>((on) => p.admin.watchBroadcast(on), (b) => b === null)).toBeNull()
  })

  it('signs a player out on every device (forceSignOutAt), a player can’t', async () => {
    const a = await admin()
    const p = await player('p@example.com')
    await a.admin.forceSignOut(p.uid)
    expect((await getDoc(doc(p.b.db, 'users', p.uid))).data()?.forceSignOutAt).toBeTruthy()
    const q = await player('q@example.com')
    await denied(q.admin.forceSignOut(p.uid))
  })
})

describe('blocks and accounts (live callables, emulator stand-ins)', () => {
  it('blocks with a reason (sign-in disabled), lists it, unblocks; a non-admin is refused and counted', async () => {
    const a = await admin()
    const p = await player('bad@example.com')
    await signOut(getAuth(p.b.app))
    await a.admin.setBlocked(p.uid, true, 'Spam in support')
    const list = await a.admin.blockedList()
    expect(list).toEqual([expect.objectContaining({ uid: p.uid, reason: 'Spam in support', emailStatus: 'skipped' })])
    await expect(signInWithEmailAndPassword(getAuth(p.b.app), 'bad@example.com', 'secret-one')).rejects.toMatchObject({ code: 'auth/user-disabled' })
    await expect(a.admin.setBlocked(a.uid, true)).rejects.toThrow(/own account/)
    await a.admin.setBlocked(p.uid, false)
    expect(await a.admin.blockedList()).toEqual([])
    await signInWithEmailAndPassword(getAuth(p.b.app), 'bad@example.com', 'secret-one')
    await expect(p.admin.setBlocked(a.uid, true)).rejects.toMatchObject({ code: 'functions/permission-denied' })
    const attempts = await a.admin.accessAttempts(presetRange('last24h', Date.now()))
    expect(attempts).toEqual([expect.objectContaining({ uid: p.uid, count: 1, what: 'setBlocked' })])
  })

  it('finds a player by exact email and lists every account a page at a time', async () => {
    const a = await admin()
    await player('one@example.com')
    await player('two@example.com')
    expect(await a.admin.findPlayer('ONE@example.com ')).toMatchObject({ email: 'one@example.com', disabled: false })
    expect(await a.admin.findPlayer('nobody@example.com')).toBeNull()
    const first = await a.admin.listAccounts(undefined, 2)
    expect(first.accounts).toHaveLength(2)
    expect(first.next).toBeTruthy()
    const rest = await a.admin.listAccounts(first.next, 2)
    expect([...first.accounts, ...rest.accounts].map((x) => x.email).sort()).toEqual(['boss@example.com', 'one@example.com', 'two@example.com'])
    expect(rest.accounts[0].providers).toEqual(['password'])
  })
})

describe('Online now (Realtime Database, live rules)', () => {
  it('players write their own status; admins on adminEmails read it live; a player can’t', async () => {
    const a = await admin()
    const p = await player('p@example.com')
    await set(ref(getDatabase(p.b.app), `status/${p.uid}/tab-12345678`), { state: 'online', since: rtdbTime(), at: rtdbTime(), email: 'p@example.com', name: 'Pat', section: 'decks' })
    const people = await until<OnlineUser[]>((on) => a.admin.watchOnline(on), (l) => l.length === 1)
    expect(people[0]).toMatchObject({ uid: p.uid, email: 'p@example.com', name: 'Pat', section: 'decks', tabs: 1 })
    const err = await new Promise<Error>((resolve) => { const off = p.admin.watchOnline(() => {}, (e) => { off(); resolve(e) }) })
    expect(String(err)).toMatch(/permission/i)
  })
})

describe('Health, crash issues and settings (live rules)', () => {
  it('pages crash reports in a range, saves crash issue states, error monitoring and ladder webhooks', async () => {
    const a = await admin()
    const p = await player('p@example.com')
    const now = Date.now()
    for (let i = 0; i < 3; i++) await asServer(`errorReports/e${i}`, { uid: S(p.uid), message: S('TypeError: boom'), source: S('zone'), appVersion: S('Lab 1'), createdAt: T(now - i * 60_000) })
    const range = presetRange('last24h', now + 1000)
    expect(await a.admin.countHealth(range)).toMatchObject({ crashes: 3 })
    const first = await a.admin.crashPage(range, 2)
    expect(first.items.map((e) => e.id)).toEqual(['e0', 'e1'])
    const next = await a.admin.crashPage(range, 2, first.cursor)
    expect(next.items.map((e) => e.id)).toEqual(['e2'])
    const fp = '0123456789abcdef'
    await a.admin.saveCrashIssues({ [fp]: { state: 'closed', note: 'fixed', closedBuild: 'Lab 1', regressed: false } })
    expect((await a.admin.crashIssues([fp]))[fp]).toMatchObject({ state: 'closed', note: 'fixed', updatedBy: a.uid })
    await a.admin.saveErrorMonitoring({ enabled: true, sampleRate: 25, alertDiscord: true, alertEmail: false }, { discordWebhook: 'https://discord.com/api/webhooks/123/abc-DEF', email: '' })
    expect(await a.admin.errorMonitoring()).toMatchObject({ settings: { sampleRate: 25, alertDiscord: true }, targets: { discordWebhook: 'https://discord.com/api/webhooks/123/abc-DEF' } })
    await a.admin.saveLadderWebhooks({ results: 'https://discord.com/api/webhooks/1/x', created: '' })
    expect(await a.admin.ladderWebhooks()).toEqual({ results: 'https://discord.com/api/webhooks/1/x', created: '' })
    // The rules refuse a webhook that isn't Discord's, and a player.
    await denied(a.admin.saveLadderWebhooks({ results: 'https://example.com/hook', created: '' }))
    await denied(p.admin.saveCrashIssues({ [fp]: { state: 'open', note: '', closedBuild: '', regressed: false } }))
  })

  it('reads every player’s summary, overlay drafts and profiles (All players, Overlay usage)', async () => {
    const a = await admin()
    const p = await player('p@example.com')
    await setDoc(doc(p.b.db, 'users', p.uid), { arenaPlayerName: 'Pat#123' }, { merge: true })
    await asServer(`users/${p.uid}/stats/summary`, { v: I(1), d: { mapValue: { fields: { '2026-12-01': { mapValue: { fields: { 'Standard|Bo1': S('2,1,2,1,1,1,1,0,0,2,1200') } } } } } } })
    await asServer(`users/${p.uid}/overlayDrafts/d1`, { v: I(1), event: S('QuickDraft_FDN'), opens: I(2), completedAt: S('2026-12-01T10:00:00Z') })
    const sums = await a.admin.playerSummaries()
    expect(sums.docs).toHaveLength(1)
    expect(sums.truncated).toBe(false)
    expect(await a.admin.overlayDrafts()).toEqual([[p.uid, expect.objectContaining({ event: 'QuickDraft_FDN', opens: 2 })]])
    expect((await a.admin.userBriefs([p.uid, 'missing']))[p.uid]).toMatchObject({ arena: 'Pat#123', email: 'p@example.com' })
  })
})

describe('complimentary plans (the Lab rules copy: pending live rules change, compPlan)', () => {
  it('an admin grants and revokes; a non-admin and the owner are refused', async () => {
    const a = await admin()
    const p = await player('p@example.com')
    await a.admin.setCompPlan(p.uid, 'pro_coach')
    expect((await getDoc(doc(p.b.db, 'users', p.uid))).data()).toMatchObject({ compPlan: 'pro_coach', compBy: a.uid })
    expect((await a.admin.compPlans([p.uid]))[p.uid]).toMatchObject({ plan: 'pro_coach', by: a.uid })
    expect(Object.keys(await a.admin.compAccounts())).toEqual([p.uid])
    // the rules refuse another plan name, and someone else as compBy
    await denied(updateDoc(doc(a.b.db, 'users', p.uid), { compPlan: 'gold', compBy: a.uid, compAt: serverTimestamp() }))
    await denied(updateDoc(doc(a.b.db, 'users', p.uid), { compPlan: 'pro', compBy: p.uid, compAt: serverTimestamp() }))
    // a partial revoke is refused
    await denied(updateDoc(doc(a.b.db, 'users', p.uid), { compPlan: deleteField() }))
    // admins can't get users/{uid} under live's rules (they query it)
    await denied(getDoc(doc(a.b.db, 'users', p.uid)))
    await a.admin.setCompPlan(p.uid, null)
    const after = (await getDoc(doc(p.b.db, 'users', p.uid))).data()
    expect(after?.compPlan).toBeUndefined()
    expect(after?.compBy).toBeUndefined()
    expect(after?.compAt).toBeUndefined()
    expect(await a.admin.compAccounts()).toEqual({})
    // the owner can't grant themselves a plan, by any write
    await denied(updateDoc(doc(p.b.db, 'users', p.uid), { compPlan: 'pro', compBy: p.uid, compAt: serverTimestamp() }))
    await denied(setDoc(doc(p.b.db, 'users', p.uid), { compPlan: 'pro' }, { merge: true }))
    await a.admin.setCompPlan(p.uid, 'pro')
    await denied(updateDoc(doc(p.b.db, 'users', p.uid), { compPlan: deleteField(), compBy: deleteField(), compAt: deleteField() }))
    await denied(updateDoc(doc(p.b.db, 'users', p.uid), { compPlan: 'pro_coach' }))
    // a non-admin can't grant anyone
    const q = await player('q@example.com')
    await denied(q.admin.setCompPlan(p.uid, 'pro'))
  })
})
