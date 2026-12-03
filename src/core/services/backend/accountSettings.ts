/**
 * The settings the live app keeps on the account (users/{uid}), saved and
 * read through the backend when it is on. Everything else stays on the device,
 * as in the live app (settings_store.dart is per device: theme, display size,
 * clickable outline, season day, auto-sync, filters).
 *
 * On the account:
 * - `discord`: the Discord name (live `setDiscordName`; removed when cleared).
 * - `tutorialDone` + `tutorialSeenAt`: the setup tutorial was finished or
 *   skipped on some device (live `setTutorialSeen`). An account counts as having
 *   seen it when either is set, or it has synced (live `UserProfile._seenTutorial`).
 *
 * Live keeps more on the account that the Lab has no setting for yet (avatar,
 * nav order, share settings, logLocationConfirmed); see docs/BACKEND.md.
 */
import type { AppUser } from '../accountService'
import { Listeners } from '../listeners'
import type { SettingsStore } from '../settingsStore'
import { cleanDiscordName } from '../../settings/discordName'
import type { PlayerCloud } from './gateway'
import type { Doc } from './liveShape'

/** Live's `UserProfile._seenTutorial`. */
export function accountSawTutorial(d: Doc | undefined): boolean {
  if (!d) return false
  const prints = d.logFingerprints
  return d.tutorialSeenAt != null || d.tutorialDone === true || d.arenaPlayerName != null || d.rank != null || d.lastLogSyncAt != null
    || (typeof prints === 'object' && prints !== null && Object.keys(prints).length > 0)
}

export interface AccountSettingsOptions {
  cloud: Promise<PlayerCloud>
  auth: { user(): AppUser | null; subscribe(fn: () => void): () => void }
  settings: SettingsStore
  /** The account is blocked: nothing is written. */
  blocked?: () => boolean
}

export class AccountSettings {
  private readonly opts: AccountSettingsOptions
  private readonly listeners = new Listeners()
  private uid: string | null = null
  private loaded = true
  /** The Discord name the account holds as far as this browser knows (null: not known; nothing is written until it is). */
  private discord: string | null = null
  private sawTutorial = false
  private comp: unknown = undefined

  constructor(opts: AccountSettingsOptions) {
    this.opts = opts
    opts.cloud.catch(() => {})
    opts.auth.subscribe(() => this.follow())
    opts.settings.subscribe(() => this.changed())
    this.follow()
  }

  /** The signed-in account's settings have been read (or could not be); true when nobody is signed in. */
  ready = () => this.loaded
  /** users/{uid}.compPlan as read at sign-in (a complimentary plan an admin granted; the billing service fails closed on it). */
  compPlan = () => this.comp
  subscribe = (fn: () => void) => this.listeners.subscribe(fn)

  private follow() {
    const u = this.opts.auth.user()
    const uid = u && !u.anonymous ? u.uid : null
    if (uid === this.uid) return
    const previous = this.uid
    this.uid = uid
    this.discord = null
    this.sawTutorial = false
    this.comp = undefined
    // The previous account's Discord name leaves this browser with it.
    if (previous && this.opts.settings.get().discordName) this.opts.settings.set({ discordName: '' })
    if (!uid) {
      this.setLoaded(true)
      return
    }
    this.setLoaded(false)
    void this.read(uid)
  }

  private async read(uid: string) {
    let user: Doc | undefined
    let ok = true
    try {
      user = await (await this.opts.cloud).readUser(uid)
    } catch {
      ok = false
    }
    if (this.uid !== uid) return
    const { settings } = this.opts
    if (ok) {
      this.discord = cleanDiscordName(user?.discord) ?? ''
      this.sawTutorial = accountSawTutorial(user)
      this.comp = user?.compPlan
      settings.set({ discordName: this.discord, showTutorial: !this.sawTutorial })
    } else {
      // Unreadable (offline): no tutorial, as live. The Discord name the account holds is unknown, so this
      // browser's is not taken for it and none is written (it would overwrite the account's) until a read works.
      this.sawTutorial = true
      settings.set({ showTutorial: false })
    }
    this.setLoaded(true)
  }

  private changed() {
    const uid = this.uid
    if (!uid || !this.loaded || this.opts.blocked?.()) return
    const s = this.opts.settings.get()
    // Only a username is saved (live cleanDiscordName); anything else leaves the account's as it is.
    const name = s.discordName ? cleanDiscordName(s.discordName) : ''
    if (this.discord !== null && name !== null && name !== this.discord) {
      this.discord = name
      void this.opts.cloud.then((c) => c.setDiscord(uid, name || null)).catch(() => {})
    }
    if (!s.showTutorial && !this.sawTutorial) {
      this.sawTutorial = true
      void this.opts.cloud.then((c) => c.markTutorialSeen(uid)).catch(() => {})
    }
  }

  private setLoaded(v: boolean) {
    if (this.loaded === v) return
    this.loaded = v
    this.listeners.notify()
  }
}
