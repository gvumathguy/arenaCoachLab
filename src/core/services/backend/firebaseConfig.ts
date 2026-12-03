/**
 * Where the backend points. Today only the local Firebase emulators are
 * allowed (the owner's decision, 2026-12-02): `backendSetup` refuses any
 * other target, and the emulator target uses a `demo-` project id, which the
 * Firebase SDK and tools can never route to a real project.
 */
export type BackendTarget = 'emulator' | 'staging' | 'production'

/** The emulators' project (ids starting `demo-` cannot reach real services). Same id as `npm run test:emulator`. */
export const EMULATOR_PROJECT = 'demo-arenacoach'

/**
 * The live web app's public Firebase client config (mtgArenaCoach
 * app/lib/firebase_options.dart, `web`), kept for the swap. NOT USED: nothing
 * connects to it until the owner says so and `backendSetup` is changed to allow it.
 */
export const LIVE_WEB_CONFIG = {
  apiKey: 'AIzaSyAQcYpHvSPca9CzaqzuhnJAJPVA_isVlHg',
  appId: '1:343441212733:web:b9da3ab7f511bda825b154',
  messagingSenderId: '343441212733',
  projectId: 'mtg-arena-coach',
  databaseURL: 'https://mtg-arena-coach-default-rtdb.firebaseio.com',
  authDomain: 'mtg-arena-coach.firebaseapp.com',
  storageBucket: 'mtg-arena-coach.firebasestorage.app',
} as const

export interface BackendSetup {
  options: { projectId: string; apiKey: string; appId: string; authDomain: string; databaseURL: string }
  emulators: { auth: string; firestore: { host: string; port: number }; functions: { host: string; port: number }; database: { host: string; port: number } }
}

/** The Firebase options and emulator addresses for a target (ports as in backend/firebase.json). Throws for anything but the emulator. */
export function backendSetup(target: BackendTarget, host = '127.0.0.1'): BackendSetup {
  if (target !== 'emulator') throw new Error(`The Lab's backend is emulator only for now; "${target}" is not allowed.`)
  return {
    options: { projectId: EMULATOR_PROJECT, apiKey: 'demo-key', appId: 'demo-app', authDomain: `${EMULATOR_PROJECT}.firebaseapp.com`, databaseURL: `https://${EMULATOR_PROJECT}-default-rtdb.firebaseio.com` },
    emulators: { auth: `http://${host}:9099`, firestore: { host, port: 8080 }, functions: { host, port: 5001 }, database: { host, port: 9000 } },
  }
}
