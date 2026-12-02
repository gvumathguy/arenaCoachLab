/**
 * Launch switches. Flip these when the Lab replaces the live app (docs/PARITY.md, launch steps).
 */
export const CONFIG = {
  /**
   * The Lab now serves arenacoach.io in place of the Flutter app. A browser
   * keeps a connected folder per app, so players who synced before must
   * connect it once more: the reconnect banner says why.
   */
  siteMoved: false,
  /**
   * Synced games are saved to the player's account and show on every device
   * (needs the backend). While false they stay in the browser that synced
   * them, and the copy that promises otherwise (other devices, signing in to
   * see them, plans and Coach as real things) is replaced by an honest line.
   */
  accountSync: false,
  /**
   * The real backend (Firebase Auth and Firestore in the live app's shape,
   * docs/BACKEND.md) instead of the in-browser fakes. Off: the app behaves as
   * before and loads no Firebase code. On: accounts and synced games use the
   * backend `backendTarget` names, and a sign-in is required (no guests).
   */
  backend: false as boolean,
  /** Only 'emulator' is allowed for now (local Firebase emulators, a demo project); anything else refuses to start. */
  backendTarget: 'emulator' as import('./services/backend/firebaseConfig').BackendTarget,
}

/** Said wherever the live app promises stats on other devices, while `CONFIG.accountSync` is off. */
export const STAYS_IN_BROWSER = 'In this test version your stats stay in this browser; sync on the computer where you play.'
