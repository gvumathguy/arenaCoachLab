import { Listeners } from './listeners'

export interface Settings {
  theme: 'dark' | 'light'
  syncFolder: string
  /** The setup tutorial hasn't been shown in this browser yet: it opens by itself once (replay from Settings). */
  showTutorial: boolean
  /** The first-sync checklist was seen before any game arrived: the dashboard confirms the first ones once ("Sync is working"). */
  firstSyncPending: boolean
  /** Sync when a match ends and every 30 minutes while the page is open (default: on). */
  autoSync: boolean
  /** Lands in a Limited build (overlay suggestions); 17 to start. */
  limitedLands: number
  /** Show "use the overlay" when a draft starts. */
  draftPrompt: boolean
  /** Keep the deck tracker during Limited games (off: the overlay fades away when the event's first match starts). */
  keepTracker: boolean
  /** Lab tester mode: every paid feature unlocked, no sign-in or purchase (for testing; on for now). */
  labAllAccess: boolean
}

export const DEFAULT_SETTINGS: Settings = { theme: 'dark', syncFolder: 'C:/Users/You/AppData/LocalLow/Wizards Of The Coast/MTGA', showTutorial: true, firstSyncPending: false, autoSync: true, limitedLands: 17, draftPrompt: true, keepTracker: false, labAllAccess: true }

export interface SettingsStore {
  get(): Settings
  set(patch: Partial<Settings>): void
  reset(): void
  subscribe(fn: () => void): () => void
}

const KEY = 'acl-settings'

/** Settings in memory, mirrored to localStorage when the browser allows it (it may throw in sandboxed frames). */
export class LocalSettingsStore implements SettingsStore {
  private value: Settings
  private listeners = new Listeners()

  private readonly initial: Partial<Settings>

  /** `initial`: values that differ from the defaults for this store (tests start with the tutorial already seen). */
  constructor(initial: Partial<Settings> = {}) {
    this.initial = initial
    this.value = { ...DEFAULT_SETTINGS, ...initial, ...this.read() }
  }

  private read(): Partial<Settings> {
    try {
      const raw = localStorage.getItem(KEY)
      return raw ? (JSON.parse(raw) as Partial<Settings>) : {}
    } catch {
      return {}
    }
  }

  private write() {
    try {
      localStorage.setItem(KEY, JSON.stringify(this.value))
    } catch {
      /* not remembered; fine */
    }
  }

  get = () => this.value
  set(patch: Partial<Settings>) {
    this.value = { ...this.value, ...patch }
    this.write()
    this.listeners.notify()
  }
  reset() {
    // The tutorial is once per browser: clearing settings doesn't bring it back.
    this.value = { ...DEFAULT_SETTINGS, ...this.initial, showTutorial: this.value.showTutorial }
    this.write()
    this.listeners.notify()
  }
  subscribe = (fn: () => void) => this.listeners.subscribe(fn)
}
