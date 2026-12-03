/**
 * TEST ONLY. Runs on the Firebase functions emulator under the demo project
 * (npm run test:emulator); never deployed: backend/ has no firebase.json, and
 * the root firebase.json (Hosting) does not name it. Stand-ins for live's
 * deleteAccount and, below, the admin callables setBlocked, findPlayer and
 * listUsers (no email is ever sent).
 *
 * A stand-in for the live app's `deleteAccount` callable
 * (mtgArenaCoach functions/src/index.ts + deleteAccount.ts), with the same end
 * state for what the Lab can see: users/{uid} and everything under it deleted,
 * then the Auth user. The live function also deletes presence, billing and
 * analytics documents; the Lab never writes those.
 */
const { onCall, HttpsError } = require('firebase-functions/v2/https')
const { initializeApp } = require('firebase-admin/app')
const { getAuth } = require('firebase-admin/auth')
const { getFirestore } = require('firebase-admin/firestore')

if (!process.env.FUNCTIONS_EMULATOR) throw new Error('This stand-in runs on the Firebase emulator only.')
if (!String(process.env.GCLOUD_PROJECT || '').startsWith('demo-')) throw new Error('This stand-in runs on a demo project only.')

initializeApp()

exports.deleteAccount = onCall({ region: 'us-central1' }, async (request) => {
  const uid = request.auth && request.auth.uid
  if (!uid) throw new HttpsError('unauthenticated', 'Sign in first.')
  const db = getFirestore()
  await db.recursiveDelete(db.collection('users').doc(uid))
  await getAuth().deleteUser(uid)
  return { ok: true }
})

// ---- Admin callables (live functions/src/block.ts), TEST ONLY ----
// Same checks and end state as live's setBlocked, findPlayer and listUsers, without the block
// email (the Lab sends no email): the caller must be an admin as the rules' isAdmin() says (a
// verified email on the Admins list, or admins/{uid} with that email); a non-admin's call is
// counted in accessAttempts/{uid} and refused.

const { FieldValue } = require('firebase-admin/firestore')
const ADMIN_LIST_DOC = 'Admins/UROaVjVFusA60yPL0jQA'

function namesHas(names, email) {
  if (Array.isArray(names)) return names.includes(email) || names.includes(email.toLowerCase())
  return typeof names === 'string' && names.toLowerCase() === email.toLowerCase()
}

async function requireAdmin(request, what) {
  const auth = request.auth
  if (!auth || !auth.uid) throw new HttpsError('unauthenticated', 'Sign in first.')
  const db = getFirestore()
  const [list, own] = await Promise.all([db.doc(ADMIN_LIST_DOC).get(), db.collection('admins').doc(auth.uid).get()])
  const email = auth.token && auth.token.email
  const verified = auth.token && auth.token.email_verified === true
  const listed = list.exists && 'Names' in list.data() && typeof email === 'string' && namesHas(list.data().Names, email)
  const ownEmail = own.exists ? own.data().email : undefined
  const legacy = typeof ownEmail === 'string' && typeof email === 'string' && ownEmail.toLowerCase() === email.toLowerCase()
  if (!verified || !email || !(listed || legacy)) {
    await db.collection('accessAttempts').doc(auth.uid).set({ count: FieldValue.increment(1), lastAt: FieldValue.serverTimestamp(), lastWhat: what }, { merge: true }).catch(() => undefined)
    throw new HttpsError('permission-denied', what === 'setBlocked' ? 'Only admins can block accounts.' : what === 'findPlayer' ? 'Only admins can look up accounts.' : 'Only admins can list accounts.')
  }
  return auth.uid
}

const notFound = (e) => e && (e.code === 'auth/user-not-found' || e.code === 'user-not-found')

exports.setBlocked = onCall({ region: 'us-central1' }, async (request) => {
  const caller = await requireAdmin(request, 'setBlocked')
  const d = request.data || {}
  if (typeof d.uid !== 'string' || !d.uid || d.uid.length > 128 || d.uid.includes('/')) throw new HttpsError('invalid-argument', 'uid is required.')
  if (typeof d.blocked !== 'boolean') throw new HttpsError('invalid-argument', 'blocked must be true or false.')
  if (d.reason !== undefined && typeof d.reason !== 'string') throw new HttpsError('invalid-argument', 'reason must be text.')
  const reason = (d.reason || '').trim().slice(0, 500)
  if (d.uid === caller) throw new HttpsError('failed-precondition', "An admin can't block their own account.")
  const db = getFirestore()
  let authUpdated = true
  const authStep = async (f) => { try { await f() } catch (e) { if (!notFound(e)) throw e; authUpdated = false } }
  if (d.blocked) {
    await db.collection('blocked').doc(d.uid).set({ blockedBy: caller, ...(reason ? { reason } : {}), blockedAt: FieldValue.serverTimestamp() })
    await authStep(() => getAuth().updateUser(d.uid, { disabled: true }))
    if (authUpdated) await authStep(() => getAuth().revokeRefreshTokens(d.uid))
    const snap = await db.collection('publicProfiles').where('ownerUid', '==', d.uid).limit(20).get()
    await Promise.all(snap.docs.map((x) => x.ref.delete()))
    const email = { status: 'skipped', reason: 'the Lab emulator sends no email' }
    await db.collection('blocked').doc(d.uid).set({ email: { ...email, at: FieldValue.serverTimestamp() } }, { merge: true })
    return { uid: d.uid, blocked: true, authUpdated, profilesHidden: snap.size, email }
  }
  await authStep(() => getAuth().updateUser(d.uid, { disabled: false }))
  await db.collection('blocked').doc(d.uid).delete()
  return { uid: d.uid, blocked: false, authUpdated, profilesHidden: 0 }
})

exports.findPlayer = onCall({ region: 'us-central1' }, async (request) => {
  await requireAdmin(request, 'findPlayer')
  const raw = request.data && request.data.email
  const email = typeof raw === 'string' ? raw.trim().toLowerCase() : ''
  if (email.length < 3 || email.length > 254 || !/^[^\s@]+@[^\s@]+$/.test(email)) throw new HttpsError('invalid-argument', 'Enter a full email address.')
  try {
    const u = await getAuth().getUserByEmail(email)
    return { found: true, uid: u.uid, email: u.email || email, name: u.displayName || '', disabled: u.disabled }
  } catch (e) {
    if (notFound(e)) return { found: false }
    throw e
  }
})

exports.listUsers = onCall({ region: 'us-central1' }, async (request) => {
  await requireAdmin(request, 'listUsers')
  const d = request.data && typeof request.data === 'object' ? request.data : {}
  const token = typeof d.pageToken === 'string' && d.pageToken.length > 0 && d.pageToken.length < 2048 ? d.pageToken : undefined
  const limit = Number.isInteger(d.limit) ? Math.min(Math.max(d.limit, 1), 1000) : 100
  const r = await getAuth().listUsers(limit, token)
  const iso = (t) => (t ? new Date(t).toISOString() : '')
  return {
    users: r.users.map((u) => ({ uid: u.uid, email: u.email || '', name: u.displayName || '', created: iso(u.metadata.creationTime), lastSignIn: iso(u.metadata.lastSignInTime), providers: u.providerData.map((p) => p.providerId), disabled: u.disabled })),
    pageToken: r.pageToken || null,
  }
})
