import { useState, useSyncExternalStore } from 'react'
import { CONFIG } from '../../core/config'
import { useServices, useSyncState, useUser } from '../../core/services/appServices'
import { PHONE_QUERY, useMediaQuery } from '../../hooks/useMediaQuery'
import '../../components/chip.css'
import './sync.css'

const DISMISS_KEY = 'acl-reconnect-dismissed'

export const RECONNECT_TEXT = {
  moved: 'We moved to arenacoach.io: reconnect your log folder once to resume auto-sync.',
  connect: 'Connect your MTGA log folder once and auto-sync picks up new games by itself.',
  mac: ' In the picker press ⌘⇧G and paste ~/Library/Logs/Wizards Of The Coast/MTGA.',
}

/** Whether the banner shows (pure, for tests): see ReconnectBanner. */
export function reconnectShows(o: { signedIn: boolean; canPickFolder: boolean; ready: boolean; kind: string; syncedBefore: boolean; phone: boolean; dismissed: boolean }) {
  return o.signedIn && o.canPickFolder && o.ready && o.kind === 'none' && o.syncedBefore && !o.phone && !o.dismissed
}

const isMac = () => typeof navigator !== 'undefined' && /Mac/i.test(navigator.platform || navigator.userAgent)

/**
 * Under the page header, until a folder is connected here (live app's
 * ReconnectBanner): a player who synced before has no folder in this browser,
 * so auto-sync can't run. Connect opens the folder picker, turns auto-sync on
 * and syncs. After the move (CONFIG.siteMoved) it explains the move; before,
 * it's a plain nudge (players who uploaded a file once) and can be dismissed.
 * "Synced before" is this browser's last sync for now; with the backend it's
 * the account's sync profile.
 */
export function ReconnectBanner() {
  const { logs, settings, sync: syncSvc } = useServices()
  const user = useUser()
  const sync = useSyncState()
  const phone = useMediaQuery(PHONE_QUERY)
  const snap = useSyncExternalStore(logs.subscribe, () => `${logs.kind()}|${logs.ready?.() ?? true}`)
  const [kind, ready] = snap.split('|')
  const [dismissed, setDismissed] = useState(() => {
    try {
      return localStorage.getItem(DISMISS_KEY) === '1'
    } catch {
      return false
    }
  })
  const [msg, setMsg] = useState('')
  const show = reconnectShows({ signedIn: !!user, canPickFolder: logs.canPickFolder(), ready: ready === 'true', kind, syncedBefore: !!sync.lastSyncedAt, phone, dismissed: dismissed && !CONFIG.siteMoved })
  if (!show) return null
  async function connect() {
    const r = await logs.pickFolder()
    if (r === 'ok') {
      settings.set({ autoSync: true })
      void syncSvc.sync()
    } else if (r === 'no-log') setMsg('That folder has no Player.log. Pick the MTGA folder.')
  }
  return (
    <div className="reconnect" role="region" aria-label="Reconnect your log folder">
      <svg viewBox="0 0 20 20" width="20" height="20" aria-hidden="true" className="reconnect__icon">
        <path d="M2.5 5.5a1.5 1.5 0 0 1 1.5-1.5h3.6l1.8 2H16a1.5 1.5 0 0 1 1.5 1.5v7A1.5 1.5 0 0 1 16 16H4a1.5 1.5 0 0 1-1.5-1.5Z" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round" />
      </svg>
      <p>{CONFIG.siteMoved ? RECONNECT_TEXT.moved : RECONNECT_TEXT.connect}{isMac() ? RECONNECT_TEXT.mac : ''}{msg ? <span className="reconnect__msg"> {msg}</span> : null}</p>
      <div className="reconnect__actions">
        <button type="button" className="chip chip--sm reconnect__btn" onClick={() => void connect()}>Connect</button>
        {!CONFIG.siteMoved && (
          <button type="button" className="connect__link" onClick={() => {
            setDismissed(true)
            try {
              localStorage.setItem(DISMISS_KEY, '1')
            } catch {
              /* for this visit */
            }
          }}>Not now</button>
        )}
      </div>
    </div>
  )
}
