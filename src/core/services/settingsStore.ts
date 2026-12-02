import { cleanDiscordName } from '../settings/discordName'
import { clampSeasonDay } from '../settings/season'
import { parseDisplaySize, type DisplaySize } from '../settings/uiScale'
import { Listeners } from './listeners'

export interface Settings {
  theme: 'dark' | 'light'
  syncFolder: string
  showTutorial: boolean
  /** Sync when a match ends and every 30 minutes while the page is open (default: on). */
  autoSync: boolean
  /** Lands in a Limited build (overlay suggestions); 17 to start. */
  limitedLands: number
  /** Show "use the overlay" when a draft starts. */
  draftPrompt: boolean
  /** Lab tester mode: every paid feature unlocked, no sign-in or purchase (for testing; on for now). */
  labAllAccess: boolean
  /** How big everything is drawn: Auto (by the window's width) or a fixed size. Per device, like the theme. */
  displaySize: DisplaySize
  /** A soft outline on cards and tiles that open something. The live app has it on by default; the Lab's
   *  cards already carry a corner arrow, so here it starts off. */
  highlightClickable: boolean
  /** Day of the month my season starts on, 1–28 (Arena's ranked seasons: the 1st). */
  seasonDay: number
  /** My Discord username, cleaned ('' when none). Kept on this device until accounts sync it. */
  discordName: string
}

export const DEFAULT_SETTINGS: Settings = { theme: 'dark', syncFolder: 'C:/Users/You/AppData/LocalLow/Wizards Of The Coast/MTGA', showTutorial: true, autoSync: true, limitedLands: 17, draftPrompt: true, labAllAccess: true, displaySize: 'auto', highlightClickable: false, seasonDay: 1, discordName: '' }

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
  }
}

/** Settings in memory, mirrored to localStorage when the browser allows it (it may throw in sandboxed frames). */
export class LocalSettingsStore implements SettingsStore {
  private value: Settings
  private listeners = new Listeners()

  constructor() {
    this.value = checked({ ...DEFAULT_SETTINGS, ...this.read() })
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
    this.value = checked({ ...this.value, ...patch })
    this.write()
    this.listeners.notify()
  }
  reset() {
    this.value = { ...DEFAULT_SETTINGS }
    this.write()
    this.listeners.notify()
  }
  subscribe = (fn: () => void) => this.listeners.subscribe(fn)
}
