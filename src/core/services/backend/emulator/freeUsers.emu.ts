/**
 * The "Free Users" check against the Firebase emulators (project demo-arenacoach) and the
 * copy of the live rules (backend/firestore.rules). The list is seeded as the server would
 * (the owner token skips the rules), as the owner keeps it in the console.
 * Run with `npm run test:emulator`; never part of `npm test`.
 */
import { FirebaseError } from 'firebase/app'
import { getAuth } from 'firebase/auth'
import { collection, getDocs, limit, query, where } from 'firebase/firestore'
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest'
import { startBackend, type StartedBackend } from '../firebaseBackend'
import { EMULATOR_PROJECT } from '../firebaseConfig'
import { FREE_USERS_COLLECTION, FreeUserCheck } from '../freeUsers'

const HOST = (process.env.FIRESTORE_EMULATOR_HOST ?? '127.0.0.1:8080').split(':')[0]
let n = 0
const started: StartedBackend[] = []

function device(): StartedBackend {
  const b = startBackend({ target: 'emulator', host: HOST, name: `free-${++n}` })
  started.push(b)
  return b
}

async function wipe() {
  await fetch(`http://${HOST}:8080/emulator/v1/projects/${EMULATOR_PROJECT}/databases/(default)/documents`, { method: 'DELETE' })
  await fetch(`http://${HOST}:9099/emulator/v1/projects/${EMULATOR_PROJECT}/accounts`, { method: 'DELETE' })
}

/** A "Free Users" doc, written as the owner does in the console. */
async function seedList(docId: string, names: string[]) {
  const url = `http://${HOST}:8080/v1/projects/${EMULATOR_PROJECT}/databases/(default)/documents/${encodeURIComponent(FREE_USERS_COLLECTION)}/${docId}`
  const fields = { Names: { arrayValue: { values: names.map((s) => ({ stringValue: s })) } } }
  const res = await fetch(url, { method: 'PATCH', headers: { Authorization: 'Bearer owner', 'Content-Type': 'application/json' }, body: JSON.stringify({ fields }) })
  if (!res.ok) throw new Error(`${res.status} ${await res.text()}`)
}

/** An account made with email and password; `verified`: its email marked verified (the link clicked), the token refreshed. */
async function account(b: StartedBackend, email: string, verified: boolean) {
  const u = await b.auth.createAccount(email, 'secret-one')
  if (verified) {
    const res = await fetch(`http://${HOST}:9099/identitytoolkit.googleapis.com/v1/projects/${EMULATOR_PROJECT}/accounts:update`, { method: 'POST', headers: { Authorization: 'Bearer owner', 'Content-Type': 'application/json' }, body: JSON.stringify({ localId: u.uid, emailVerified: true }) })
    if (!res.ok) throw new Error(`${res.status} ${await res.text()}`)
    const cur = getAuth(b.app).currentUser!
    await cur.reload()
    await cur.getIdToken(true)
  }
  return u
}

const theQuery = (b: StartedBackend, name: string, max: number | null = 1) =>
  getDocs(max == null ? query(collection(b.db, FREE_USERS_COLLECTION), where('Names', 'array-contains', name)) : query(collection(b.db, FREE_USERS_COLLECTION), where('Names', 'array-contains', name), limit(max)))
const denied = (p: Promise<unknown>) => expect(p).rejects.toSatisfy((e) => e instanceof FirebaseError && e.code === 'permission-denied')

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

describe('"Free Users" (live rules)', () => {
  it('a listed user with a verified email may run the query and is unlocked', async () => {
    await seedList('friends', ['someone@example.com', 'friend@example.com'])
    const b = device()
    await account(b, 'friend@example.com', true)
    const q = await theQuery(b, 'friend@example.com')
    expect(q.docs.map((d) => d.id)).toEqual(['friends'])
    expect(await b.freeUsers.isListed('friend@example.com')).toBe(true)
    // End to end: the check the app runs after a sign-in.
    const check = new FreeUserCheck({ auth: Promise.resolve(b.auth), freeUsers: Promise.resolve(b.freeUsers) })
    await check.whenIdle()
    expect(check.complimentary()).toBe(true)
  })

  it('an unverified email is refused, and stays free', async () => {
    await seedList('friends', ['friend@example.com'])
    const b = device()
    await account(b, 'friend@example.com', false)
    await denied(theQuery(b, 'friend@example.com'))
    expect(await b.freeUsers.isListed('friend@example.com')).toBe(false)
    const check = new FreeUserCheck({ auth: Promise.resolve(b.auth), freeUsers: Promise.resolve(b.freeUsers) })
    await check.whenIdle()
    expect(check.complimentary()).toBe(false)
  })

  it('a verified user not on the list finds nothing and stays free', async () => {
    await seedList('friends', ['friend@example.com'])
    const b = device()
    await account(b, 'other@example.com', true)
    expect((await theQuery(b, 'other@example.com')).docs).toEqual([])
    expect(await b.freeUsers.isListed('other@example.com')).toBe(false)
  })

  it('refuses asking about someone else, a query without the limit, and a signed-out visitor', async () => {
    await seedList('friends', ['friend@example.com'])
    const b = device()
    await account(b, 'other@example.com', true)
    await denied(theQuery(b, 'friend@example.com'))
    await denied(theQuery(b, 'other@example.com', null))
    await denied(theQuery(b, 'other@example.com', 5))
    await b.auth.signOut()
    await denied(theQuery(b, 'friend@example.com'))
  })
})
