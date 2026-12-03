/**
 * TEST ONLY. Runs on the Firebase functions emulator under the demo project
 * (npm run test:emulator); never deployed: backend/ has no firebase.json, and
 * the root firebase.json (Hosting) does not name it.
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
