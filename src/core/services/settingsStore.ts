import { cleanDiscordName } from '../settings/discordName'
import { clampSeasonDay } from '../settings/season'
import { parseDisplaySize, type DisplaySize } from '../settings/uiScale'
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
  /** How big everything is drawn: Auto (by the window's width) or a fixed size. Per device, like the theme. */
  displaySize: DisplaySize
  /** A soft outline on cards and tiles that open something. The live app has it on by default; the Lab's
   *  cards already carry a corner arrow, so here it starts off. */
  highlightClickable: boolean
  /** Day of the month my season starts on, 1–28 (Arena's ranked seasons: the 1st). */
  seasonDay: number
  /** My Discord username, cleaned ('' when none). On this device; with the backend on, also on the account (AccountSettings). */
  discordName: string
  /** The set picked under "Choose your set" on the Overlay page ('' none): a set code, or `special:Name` for a cube. */
  overlaySet: string
  /** Sealed picked there (the confidence then speaks to deck builds). */
  overlaySealed: boolean
  /** How the pop-up opens: small for a corner over Arena on one screen, full size beside it on two, or by the screens found. */
  overlayLayout: OverlayLayout
  /** The "Playing on one screen?" tip was dismissed. */
  oneScreenTipSeen: boolean
}

export type OverlayLayout = 'auto' | 'one' | 'two'
const LAYOUTS: OverlayLayout[] = ['auto', 'one', 'two']

export const DEFAULT_SETTINGS: Settings = { theme: 'dark', syncFolder: 'C:/Users/You/AppData/LocalLow/Wizards Of The Coast/MTGA', showTutorial: true, firstSyncPending: false, autoSync: true, limitedLands: 17, draftPrompt: true, keepTracker: false, labAllAccess: true, displaySize: 'auto', highlightClickable: false, seasonDay: 1, discordName: '', overlaySet: '', overlaySealed: false, overlayLayout: 'auto', oneScreenTipSeen: false }

export interface SettingsStore {
  get(): Settings
  set(patch: Partial<Settings>): void
  reset(): void
  subscribe(fn: () => void): () => void
}

const KEY = 'acl-settings'

/** Saved values are untrusted (an older build, an edited store): the ones with a fixed shape are re-checked. */
function checked(s: Settings): Settings {
  return {
    ...s,
    displaySize: parseDisplaySize(s.displaySize),
    highlightClickable: s.highlightClickable === true,
    seasonDay: clampSeasonDay(s.seasonDay),
    discordName: cleanDiscordName(s.discordName) ?? '',
    overlaySet: typeof s.overlaySet === 'string' ? s.overlaySet.slice(0, 80) : '',
    overlaySealed: s.overlaySealed === true,
    overlayLayout: LAYOUTS.includes(s.overlayLayout) ? s.overlayLayout : 'auto',
    oneScreenTipSeen: s.oneScreenTipSeen === true,
  }
}

/** Settings in memory, mirrored to localStorage when the browser allows it (it may throw in sandboxed frames). */
export class LocalSettingsStore implements SettingsStore {
  private value: Settings
  private listeners = new Listeners()

  private readonly initial: Partial<Settings>

  /** `initial`: values that differ from the defaults for this store (tests start with the tutorial already seen). */
  constructor(initial: Partial<Settings> = {}) {
    this.initial = initial
    this.value = checked({ ...DEFAULT_SETTINGS, ...initial, ...this.read() })
  }

  private read(): Partial<Settings> {
    try {
      const raw = localStorage.getItem(KEY)
      const saved: unknown = raw ? JSON.parse(raw) : null
      // Only a plain object is a saved settings value; anything else (an array, a string) is ignored.
      return saved !== null && typeof saved === 'object' && !Array.isArray(saved) ? (saved as Partial<Settings>) : {}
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
    this.value = checked({ ...this.value, ...patch })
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
