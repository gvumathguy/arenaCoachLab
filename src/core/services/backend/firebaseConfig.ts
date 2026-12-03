import { PRODUCTION } from '../../build'

/**
 * Where the backend points: the local Firebase emulators (a `demo-` project the SDK and tools
 * can never route to a real one) or the live project. The live target is allowed only in a
 * production build (`npm run build:prod`, a build-time constant): `backendSetup` and
 * `checkStart` refuse it anywhere else, so the Lab's test build, dev and the tests can only
 * reach the emulators.
 */
export type BackendTarget = 'emulator' | 'live' | 'staging'

/** The target a build uses: the live project only when it is a production build with the backend on. */
export function backendTargetFor(build: { production: boolean; backend: boolean }): BackendTarget {
  return build.production && build.backend ? 'live' : 'emulator'
}

/** The emulators' project (ids starting `demo-` cannot reach real services). Same id as `npm run test:emulator`. */
export const EMULATOR_PROJECT = 'demo-arenacoach'

/**
 * The live web app's public Firebase client config (mtgArenaCoach
 * app/lib/firebase_options.dart, `web`). Used only by the `live` target, which only a
 * production build may select.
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
  options: { projectId: string; apiKey: string; appId: string; authDomain: string; messagingSenderId?: string; storageBucket?: string; databaseURL?: string }
  /** The local emulators; null for the live project. */
  emulators: { auth: string; firestore: { host: string; port: number }; functions: { host: string; port: number }; database: { host: string; port: number } } | null
}

const LIVE_ONLY_IN_PRODUCTION = 'The live backend is for the production build only (npm run build:prod).'

/**
 * The Firebase options and emulator addresses for a target (ports as in backend/firebase.json).
 * `live` only in a production build; `staging` throws (no staging project yet).
 */
export function backendSetup(target: BackendTarget, host = '127.0.0.1', production = PRODUCTION): BackendSetup {
  if (target === 'live') {
    if (!production) throw new Error(LIVE_ONLY_IN_PRODUCTION)
    return { options: { ...LIVE_WEB_CONFIG }, emulators: null }
  }
  if (target !== 'emulator') throw new Error(`The Lab's backend is emulator or live only; "${target}" is not allowed.`)
  return {
    options: { projectId: EMULATOR_PROJECT, apiKey: 'demo-key', appId: 'demo-app', authDomain: `${EMULATOR_PROJECT}.firebaseapp.com`, databaseURL: `https://${EMULATOR_PROJECT}-default-rtdb.firebaseio.com` },
    emulators: { auth: `http://${host}:9099`, firestore: { host, port: 8080 }, functions: { host, port: 5001 }, database: { host, port: 9000 } },
  }
}

/**
 * The last check before Firebase starts: the emulator target must be a `demo-` project on the
 * emulators; the live target must be the live project, with no emulators, in a production
 * build. Throws otherwise.
 */
export function checkStart(target: BackendTarget, setup: BackendSetup, production = PRODUCTION): void {
  if (target === 'live') {
    if (!production) throw new Error(LIVE_ONLY_IN_PRODUCTION)
    if (setup.options.projectId !== LIVE_WEB_CONFIG.projectId || setup.emulators) throw new Error('The live target must be the live project, without emulators.')
    return
  }
  if (!setup.options.projectId.startsWith('demo-')) throw new Error('The backend may only start on a demo project (emulators).')
  if (!setup.emulators) throw new Error('The emulator target needs the emulators.')
}
