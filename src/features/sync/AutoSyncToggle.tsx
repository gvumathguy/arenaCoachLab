import { useEffect, useState } from 'react'
import { Link } from 'react-router'
import { useAutoSync, useLogSource, useServices, useSettings, useSyncPhase, useSyncState } from '../../core/services/appServices'

/** How long ago `iso` was, in words: "just now", "4 min ago", "2 h ago", "yesterday", "3 days ago". */
export function agoText(iso: string, now: number): string {
  const s = Math.max(0, (now - Date.parse(iso)) / 1000)
  if (!Number.isFinite(s) || s < 60) return 'just now'
  if (s < 3600) return `${Math.floor(s / 60)} min ago`
  if (s < 86400) return `${Math.floor(s / 3600)} h ago`
  const d = Math.floor(s / 86400)
  return d === 1 ? 'yesterday' : `${d} days ago`
}

export interface AutoSyncFacts {
  on: boolean
  folder: boolean
  busy: boolean
  /** The browser needs a click (Sync) before it reads the folder again. */
  needsPermission: boolean
  lastSyncedAt: string | null
  now: number
}

/** What auto-sync is doing, in the words beside its switch (the switch already says "Auto-sync"). */
export function autoSyncStatus(f: AutoSyncFacts): string {
  const last = f.lastSyncedAt ? `last sync ${agoText(f.lastSyncedAt, f.now)}` : ''
  if (!f.on) return last ? `Off · ${last}` : 'Off'
  if (!f.folder) return 'Needs the folder'
  if (f.busy) return 'Syncing…'
  if (f.needsPermission) return 'Paused: press Sync to allow access'
  return last ? last[0].toUpperCase() + last.slice(1) : 'On'
}

/** Now, refreshed every 30 s so "4 min ago" stays true. */
function useNow(every = 30_000) {
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), every)
    return () => clearInterval(t)
  }, [every])
  return now
}

/**
 * Auto-sync at a glance under the Sync button: a switch to turn it on or off
 * (the same setting as Settings › Arena log) and when the last sync was.
 * Games arrive when a match ends (the match-end watch); the timed sync is a
 * slow backstop, so there's no countdown.
 */
export function AutoSyncToggle() {
  const { settings } = useServices()
  const auto = useAutoSync()
  const on = useSettings().autoSync
  const folder = useLogSource() === 'folder'
  const phase = useSyncPhase()
  const { lastSyncedAt } = useSyncState()
  const now = useNow()
  if (!auto) return null
  const busy = phase === 'reading' || phase === 'parsing' || phase === 'merging'
  const status = autoSyncStatus({ on, folder, busy, needsPermission: auto.paused === 'permission', lastSyncedAt, now })
  return (
    <div className={`autosync ${on ? 'is-on' : ''}`}>
      <button type="button" role="switch" aria-checked={on} className="autosync__switch" onClick={() => settings.set({ autoSync: !on })}>
        <span className="autosync__track" aria-hidden="true"><span className="autosync__knob" /></span>
        Auto-sync
      </button>
      <span className="autosync__state" data-testid="autosync-state">{status}</span>
      {on && !folder && <Link to="/app/settings#arena-log" className="autosync__link">Connect</Link>}
    </div>
  )
}
