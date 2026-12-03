import { BACKEND_ON, PRODUCTION } from './build'
import { backendTargetFor } from './services/backend/firebaseConfig'

/**
 * Launch switches, set by the build (src/core/build.ts): the Lab's test build has them all
 * off; `npm run build:prod` (the build that replaces the live app) turns them on.
 */
export const CONFIG = {
  /**
   * The Lab now serves arenacoach.io in place of the Flutter app. A browser
   * keeps a connected folder per app, so players who synced before must
   * connect it once more: the reconnect banner says why. On in a production build.
   */
  siteMoved: PRODUCTION,
  /**
   * Synced games are saved to the player's account and show on every device
   * (needs the backend). While false they stay in the browser that synced
   * them, and the copy that promises otherwise (other devices, signing in to
   * see them, plans and Coach as real things) is replaced by an honest line.
   * On in a production build with the backend.
   */
  accountSync: PRODUCTION && BACKEND_ON,
  /**
   * The real backend (Firebase Auth and Firestore in the live app's shape,
   * docs/BACKEND.md) instead of the in-browser fakes. Off: the app behaves as
   * before and loads no Firebase code. On: accounts and synced games use the
   * backend `backendTarget` names, and a sign-in is required (no guests).
   * Off unless the build sets `LAB_BACKEND=on` (`npm run build:prod` does).
   */
  backend: BACKEND_ON,
  /** The live project only in a production build with the backend on; the local emulators otherwise. */
  backendTarget: backendTargetFor({ production: PRODUCTION, backend: BACKEND_ON }),
}

/** Said wherever the live app promises stats on other devices, while `CONFIG.accountSync` is off. */
export const STAYS_IN_BROWSER = 'In this test version your stats stay in this browser; sync on the computer where you play.'
