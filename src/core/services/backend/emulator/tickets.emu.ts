/**
 * Support tickets on the Firebase emulators, against the copy of the live rules
 * (backend/firestore.rules): the player's side, the 5-a-day limit, admins, and
 * another account refused. Run with `npm run test:emulator`.
 */
import { FirebaseError } from 'firebase/app'
import { createUserWithEmailAndPassword, getAuth, signInWithEmailAndPassword } from 'firebase/auth'
import { collection, doc, getDoc, getDocs, serverTimestamp, setDoc, updateDoc, writeBatch } from 'firebase/firestore'
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest'
import { startBackend, type StartedBackend } from '../firebaseBackend'
import { EMULATOR_PROJECT } from '../firebaseConfig'
import { GatewayError } from '../gateway'
import { ISSUE_LIMITS, LIMIT_MESSAGE, issueDay, isUnread, type IssueDraft, type IssueMessage, type IssueTicket } from '../../../tickets'
import type { TicketService } from '../../ticketService'

const HOST = (process.env.FIRESTORE_EMULATOR_HOST ?? '127.0.0.1:8080').split(':')[0]
let n = 0
const started: StartedBackend[] = []

function device(now?: () => number): StartedBackend {
  const b = startBackend({ target: 'emulator', host: HOST, name: `tickets-${++n}`, ticketsNow: now })
  started.push(b)
  return b
}

async function wipe() {
  await fetch(`http://${HOST}:8080/emulator/v1/projects/${EMULATOR_PROJECT}/databases/(default)/documents`, { method: 'DELETE' })
  await fetch(`http://${HOST}:9099/emulator/v1/projects/${EMULATOR_PROJECT}/accounts`, { method: 'DELETE' })
}

/** Writes a document as the server would (the emulator's owner token skips the rules). */
async function asServer(path: string, fields: Record<string, unknown>) {
  const res = await fetch(`http://${HOST}:8080/v1/projects/${EMULATOR_PROJECT}/databases/(default)/documents/${path}`, { method: 'PATCH', headers: { Authorization: 'Bearer owner', 'Content-Type': 'application/json' }, body: JSON.stringify({ fields }) })
  if (!res.ok) throw new Error(`seeding ${path} failed: ${res.status}`)
}

const denied = async (p: Promise<unknown>) => {
  await expect(p).rejects.toSatisfy((e) => (e instanceof FirebaseError || e instanceof GatewayError) && e.code === 'permission-denied')
}

/** A signed-in player on their own device, with the profile document live writes at sign-in. */
async function player(email: string, opts: { profile?: boolean; now?: () => number } = {}): Promise<{ b: StartedBackend; uid: string; tickets: TicketService }> {
  const b = device(opts.now)
  const cred = await createUserWithEmailAndPassword(getAuth(b.app), email, 'secret-one')
  if (opts.profile !== false) await setDoc(doc(b.db, 'users', cred.user.uid), { displayName: email }, { merge: true })
  return { b, uid: cred.user.uid, tickets: b.tickets }
}

/** An admin: verified email (Auth emulator) and an admins/{uid} entry (seeded as the server). */
async function admin(): Promise<{ b: StartedBackend; uid: string; tickets: TicketService }> {
  const p = await player('boss@example.com')
  await asServer(`admins/${p.uid}`, { email: { stringValue: 'boss@example.com' } })
  const res = await fetch(`http://${HOST}:9099/identitytoolkit.googleapis.com/v1/projects/${EMULATOR_PROJECT}/accounts:update`, { method: 'POST', headers: { Authorization: 'Bearer owner', 'Content-Type': 'application/json' }, body: JSON.stringify({ localId: p.uid, emailVerified: true }) })
  if (!res.ok) throw new Error('verifying the admin failed')
  // A fresh token carries email_verified.
  await signInWithEmailAndPassword(getAuth(p.b.app), 'boss@example.com', 'secret-one')
  await getAuth(p.b.app).currentUser?.getIdToken(true)
  return p
}

/** The first answer of a watch. */
function once<T>(watch: (on: (v: T) => void, onError: (e: Error) => void) => () => void): Promise<T> {
  return new Promise((resolve, reject) => {
    let off: (() => void) | undefined
    let done = false
    off = watch((v) => { done = true; off?.(); resolve(v) }, (e) => { done = true; off?.(); reject(e) })
    if (done) off()
  })
}

/** Waits for a watch to report a value that passes `ok`. */
function until<T>(watch: (on: (v: T) => void) => () => void, ok: (v: T) => boolean): Promise<T> {
  return new Promise((resolve) => {
    let off: (() => void) | undefined
    let hit: T | undefined
    off = watch((v) => {
      if (!ok(v)) return
      hit = v
      off?.()
      resolve(v)
    })
    if (hit !== undefined) off()
  })
}

const draft = (over: Partial<IssueDraft> = {}): IssueDraft => ({ category: 'sync', subject: 'Games missing', body: 'Two games never showed up.', contactMethod: 'chat', device: 'Chrome on Linux', appVersion: 'Lab test', plan: 'Free', ...over })

beforeAll(async () => {
  const up = await fetch(`http://${HOST}:8080/`).then((r) => r.ok, () => false)
  if (!up) throw new Error('The Firestore emulator is not running. Use `npm run test:emulator`.')
  await wipe()
})
afterEach(async () => {
  await Promise.all(started.splice(0).map((b) => b.stop()))
  await wipe()
})
afterAll(wipe)

describe('support tickets: the player (live rules)', () => {
  it('creates a ticket in live’s shape and lists it', async () => {
    const { b, uid, tickets } = await player('p@example.com')
    const t = await tickets.submit(draft({ contactMethod: 'email', email: 'p@example.com' }))
    const day = issueDay(Date.now())
    expect(t.id).toBe(`${uid}_${day}_1`)
    const stored = (await getDoc(doc(b.db, 'supportTickets', t.id))).data()
    expect(stored).toMatchObject({ uid, day, slot: 1, category: 'sync', subject: 'Games missing', body: 'Two games never showed up.', contactMethod: 'email', email: 'p@example.com', status: 'open', device: 'Chrome on Linux', appVersion: 'Lab test', plan: 'Free' })
    expect(Object.keys(stored ?? {}).sort()).toEqual(['appVersion', 'body', 'category', 'contactMethod', 'createdAt', 'day', 'device', 'email', 'plan', 'slot', 'status', 'subject', 'uid'])
    const mine = await until<IssueTicket[]>((on) => tickets.watchMine(on), (l) => l.length === 1)
    expect(mine[0]).toMatchObject({ id: t.id, status: 'open', subject: 'Games missing' })
    expect(mine[0].createdAt).toMatch(/^\d{4}-/)
  })

  it('allows 5 a day, then says live’s limit', async () => {
    const { tickets } = await player('five@example.com')
    for (let i = 0; i < ISSUE_LIMITS.perDay; i++) await tickets.submit(draft({ subject: `Issue ${i + 1}` }))
    await expect(tickets.submit(draft())).rejects.toThrow(LIMIT_MESSAGE)
    expect(await once<IssueTicket[]>((on, err) => tickets.watchMine(on, err))).toHaveLength(5)
  })

  it('the rules refuse a sixth slot written by hand', async () => {
    const { b, uid } = await player('hand@example.com')
    const day = issueDay(Date.now())
    await denied(setDoc(doc(b.db, 'supportTickets', `${uid}_${day}_6`), { uid, day, slot: 6, category: 'bug', subject: 's', body: 'b', contactMethod: 'chat', status: 'open', createdAt: serverTimestamp() }))
  })

  it('replies, sees support’s reply as unread, marks it seen, and reopens a closed ticket', async () => {
    const p = await player('r@example.com')
    const a = await admin()
    const t = await p.tickets.submit(draft())
    await p.tickets.userReply(t.id, 'It happened again today.')
    await a.tickets.adminReply(t, 'Can you upload Player-prev.log?')
    const msgs = await until<IssueMessage[]>((on) => p.tickets.watchMessages(t.id, on), (l) => l.length === 2)
    expect(msgs.map((m) => [m.fromAdmin, m.text])).toEqual([[false, 'It happened again today.'], [true, 'Can you upload Player-prev.log?']])
    expect(await until<boolean>((on) => p.tickets.watchUnread(on), (v) => v)).toBe(true)
    const replied = await until<IssueTicket | null>((on) => p.tickets.watchTicket(t.id, on), (x) => !!x && isUnread(x))
    expect(replied?.status).toBe('in_progress')
    await p.tickets.markSeen(t.id)
    await p.tickets.clearUnread()
    await until<IssueTicket | null>((on) => p.tickets.watchTicket(t.id, on), (x) => !!x && !isUnread(x))
    expect(await until<boolean>((on) => p.tickets.watchUnread(on), (v) => !v)).toBe(false)

    await a.tickets.setStatus(replied!, 'closed')
    const closed = (await getDoc(doc(a.b.db, 'supportTickets', t.id))).data()
    expect(closed).toMatchObject({ status: 'closed', closedBy: a.uid, closedByEmail: 'boss@example.com', closedMonth: new Date().toISOString().slice(0, 7) })
    await expect(p.tickets.userReply(t.id, 'one more')).rejects.toBeTruthy()
    await p.tickets.reopen(t.id)
    expect((await until<IssueTicket | null>((on) => p.tickets.watchTicket(t.id, on), (x) => x?.status === 'open'))?.status).toBe('open')
    await p.tickets.userReply(t.id, 'one more')
  })
})

describe('support tickets: other accounts are refused', () => {
  it('another player can’t read, list, reply to, reopen or create tickets for someone else', async () => {
    const owner = await player('owner@example.com')
    const t = await owner.tickets.submit(draft())
    const other = await player('other@example.com')
    await denied(getDoc(doc(other.b.db, 'supportTickets', t.id)))
    await denied(getDocs(collection(other.b.db, 'supportTickets')))
    await denied(getDocs(collection(other.b.db, 'supportTickets', t.id, 'messages')))
    await denied(other.tickets.userReply(t.id, 'not mine'))
    await denied(updateDoc(doc(other.b.db, 'supportTickets', t.id), { status: 'closed' }))
    const day = issueDay(Date.now())
    await denied(setDoc(doc(other.b.db, 'supportTickets', `${owner.uid}_${day}_2`), { uid: owner.uid, day, slot: 2, category: 'bug', subject: 's', body: 'b', contactMethod: 'chat', status: 'open', createdAt: serverTimestamp() }))
    // And their own list holds only their own.
    expect(await once<IssueTicket[]>((on, err) => other.tickets.watchMine(on, err))).toEqual([])
  })

  it('a player can’t use the admin calls', async () => {
    const owner = await player('owner2@example.com')
    const t = await owner.tickets.submit(draft())
    const other = await player('other2@example.com')
    await denied(other.tickets.adminList())
    await denied(other.tickets.adminReply(t, 'pretending'))
    await denied(other.tickets.setStatus(t, 'closed'))
    await denied(other.tickets.adminNotes(t.id))
    // Not even on their own ticket.
    await denied(owner.tickets.setStatus(t, 'closed'))
    await denied(owner.tickets.addAdminNote(t.id, 'self note'))
  })

  it('a blocked player can’t submit', async () => {
    const p = await player('blocked@example.com')
    await asServer(`blocked/${p.uid}`, { reason: { stringValue: 'test' } })
    // Every slot is refused, so live's "try again later" words (the rules refuse, nothing is written).
    await expect(p.tickets.submit(draft())).rejects.toThrow('Couldn’t submit the issue right now. Please email us instead.')
    expect(await once<IssueTicket[]>((on, err) => p.tickets.watchMine(on, err))).toEqual([])
  })
})

describe('support tickets: edges', () => {
  it('an admin reply and a new thread reach a player who has no profile document (the unread flag is skipped)', async () => {
    const p = await player('noprofile@example.com', { profile: false })
    const a = await admin()
    const t = await p.tickets.submit(draft())
    await a.tickets.adminReply(t, 'Here is the answer.')
    const msgs = await until<IssueMessage[]>((on) => p.tickets.watchMessages(t.id, on), (l) => l.length === 1)
    expect(msgs[0].text).toBe('Here is the answer.')
    expect((await getDoc(doc(a.b.db, 'supportTickets', t.id))).data()).toMatchObject({ status: 'in_progress' })
    const thread = await a.tickets.adminStartThread(p.uid, 'Hello from support.')
    expect((await getDoc(doc(a.b.db, 'supportTickets', thread.id))).exists()).toBe(true)
  })

  it('just after UTC midnight on a fast client clock, the issue is filed under the server’s day', async () => {
    const tomorrow = new Date()
    tomorrow.setUTCHours(24, 1, 0, 0)
    const p = await player('midnight@example.com', { now: () => tomorrow.getTime() })
    const t = await p.tickets.submit(draft())
    expect(t.id).toBe(`${p.uid}_${issueDay(Date.now())}_1`)
    expect((await getDoc(doc(p.b.db, 'supportTickets', t.id))).data()?.day).toBe(issueDay(Date.now()))
  })
})

describe('support tickets: deleting a long thread', () => {
  it('deletes a ticket with more messages than one batch holds', async () => {
    const p = await player('long@example.com')
    const a = await admin()
    const t = await p.tickets.submit(draft())
    for (let round = 0; round < 2; round++) {
      const batch = writeBatch(a.b.db)
      for (let i = 0; i < 260; i++) batch.set(doc(collection(a.b.db, 'supportTickets', t.id, 'messages')), { from: 'admin', text: `m${round}-${i}`, at: serverTimestamp() })
      await batch.commit()
    }
    await a.tickets.deleteTickets([t])
    expect((await getDocs(collection(a.b.db, 'supportTickets', t.id, 'messages'))).size).toBe(0)
  })
})

describe('support tickets: admins (live rules)', () => {
  it('lists, counts, marks replied, removes and restores, notes, threads and deletes', async () => {
    const p = await player('x@example.com')
    const a = await admin()
    const one = await p.tickets.submit(draft({ subject: 'First', contactMethod: 'email', email: 'x@example.com' }))
    await p.tickets.submit(draft({ subject: 'Second' }))
    const list = await a.tickets.adminList()
    expect(list.map((t) => t.subject)).toEqual(['First', 'Second'])
    expect(await a.tickets.adminCounts()).toEqual({ open: 2, inProgress: 0, closedMonth: 0, closed: 0 })
    expect(await a.tickets.openTicketCount()).toBe(2)
    expect((await a.tickets.userTickets(p.uid)).map((t) => t.subject)).toEqual(['Second', 'First'])

    await a.tickets.markReplied(one)
    await a.tickets.setStatus({ ...one, status: 'in_progress' }, 'closed')
    expect(await a.tickets.adminCounts()).toEqual({ open: 1, inProgress: 0, closedMonth: 1, closed: 1 })
    await a.tickets.setStatus({ ...one, status: 'closed' }, 'open')
    expect((await getDoc(doc(a.b.db, 'supportTickets', one.id))).data()).toMatchObject({ status: 'open', closedAt: null, closedBy: null, closedByEmail: null, closedMonth: null })

    await a.tickets.setRemoved([one], true)
    expect((await a.tickets.adminList()).find((t) => t.id === one.id)).toMatchObject({ removed: true, removedBy: 'boss@example.com' })
    await a.tickets.setRemoved([one], false)
    expect((await a.tickets.adminList()).find((t) => t.id === one.id)?.removed).toBe(false)

    const note = await a.tickets.addAdminNote(one.id, 'Refund sent.')
    expect(await a.tickets.adminNotes(one.id)).toMatchObject([{ id: note.id, text: 'Refund sent.', authorEmail: 'boss@example.com', authorUid: a.uid }])
    // The ticket's owner never reads them.
    await denied(getDocs(collection(p.b.db, 'adminTicketNotes', one.id, 'notes')))
    await a.tickets.deleteAdminNote(one.id, note.id)
    expect(await a.tickets.adminNotes(one.id)).toEqual([])

    expect(await a.tickets.openAdminThread(p.uid)).toBeNull()
    const thread = await a.tickets.adminStartThread(p.uid, 'Hi, a question about your sync.')
    expect(thread).toMatchObject({ uid: p.uid, fromSupport: true, subject: 'Message from support', status: 'in_progress' })
    expect((await a.tickets.openAdminThread(p.uid))?.id).toBe(thread.id)
    // The player sees it, with the unread flag.
    expect(await until<boolean>((on) => p.tickets.watchUnread(on), (v) => v)).toBe(true)
    expect((await until<IssueTicket[]>((on) => p.tickets.watchMine(on), (l) => l.length === 3)).some((t) => t.fromSupport)).toBe(true)

    await a.tickets.addAdminNote(one.id, 'Goes with the ticket.')
    await a.tickets.deleteTickets([one])
    expect((await getDoc(doc(a.b.db, 'supportTickets', one.id))).exists()).toBe(false)
    expect((await getDocs(collection(a.b.db, 'adminTicketNotes', one.id, 'notes'))).size).toBe(0)
  })
})
