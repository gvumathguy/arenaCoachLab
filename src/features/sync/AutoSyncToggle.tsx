import { useEffect, useState } from 'react'
import { Link } from 'react-router'
import { useAutoSync, useLogFolder, useLogSource, useServices, useSettings, useSyncPhase, useSyncState } from '../../core/services/appServices'
import { syncWarning } from '../../core/syncProblems'

/** How often the folder is looked at again while it has no Player.log (as the live app's warning does). */
const RECHECK_MS = 30_000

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
 * The standing warning beside the last-sync time: the folder has no
 * Player.log, Chrome won't answer about it or blocks it, or a sync (automatic
 * ones too) couldn't read the log. '' when all is well or a Sync is running.
 * While the folder is amiss it is looked at again every 30 s (no read, never
 * asks), so the warning goes once Arena writes the log.
 */
function useSyncWarning(): string {
  const { logs } = useServices()
  const auto = useAutoSync()
  const on = useSettings().autoSync
  const folder = useLogSource() === 'folder'
  const phase = useSyncPhase()
  const { problem } = useSyncState()
  const logFolder = useLogFolder()
  const amiss = folder && (logFolder.state === 'no-log' || logFolder.state === 'stuck')
  useEffect(() => {
    if (!amiss || !logs.check) return
    const t = setInterval(() => void logs.check?.(), RECHECK_MS)
    return () => clearInterval(t)
  }, [amiss, logs])
  const busy = phase === 'reading' || phase === 'parsing' || phase === 'merging'
  return busy ? '' : syncWarning({ folderState: folder ? logFolder.state : null, problem, autoError: on ? (auto?.lastError ?? null) : null, folder: logFolder.name })
}

/**
 * Under the Sync button in every section's header (live app: the Sync pill's
 * status line): when the last sync was, and the standing warning.
 */
export function SyncStanding() {
  const { lastSyncedAt } = useSyncState()
  const now = useNow()
  const warning = useSyncWarning()
  return (
    <div className="autosync autosync--line">
      <span className="autosync__state" data-testid="sync-last">{lastSyncedAt ? `Synced ${agoText(lastSyncedAt, now)}` : 'Never synced'}</span>
      {warning && <span className="autosync__warn" role="status" data-testid="autosync-warn">{warning}</span>}
    </div>
  )
}

/**
 * Auto-sync at a glance under the Sync button: a switch to turn it on or off
 * (the same setting as Settings › Arena log) and when the last sync was.
 * Games arrive when a match ends (the match-end watch); the timed sync is a
 * slow backstop, so there's no countdown. Beside it, a standing warning when
 * the folder has no Player.log, Chrome won't answer about it, or a sync
 * (automatic ones too) couldn't read the log.
 */
export function AutoSyncToggle() {
  const { settings } = useServices()
  const auto = useAutoSync()
  const on = useSettings().autoSync
  const folder = useLogSource() === 'folder'
  const phase = useSyncPhase()
  const { lastSyncedAt } = useSyncState()
  const now = useNow()
  const warning = useSyncWarning()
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
      {warning && <span className="autosync__warn" role="status" data-testid="autosync-warn">{warning}</span>}
    </div>
  )
}
