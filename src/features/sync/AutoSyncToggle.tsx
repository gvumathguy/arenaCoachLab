import { useEffect, useState } from 'react'
import { Link } from 'react-router'
import { useAutoSync, useLogFolder, useLogSource, useServices, useSettings, useSyncPhase, useSyncState } from '../../core/services/appServices'
import { syncWarning, syncWarningShort } from '../../core/syncProblems'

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

/** Auto-sync in two words, for the top bar: on, off, or paused (waiting for a click on Sync, or with no folder to watch). */
export function autoSyncShort(f: AutoSyncFacts): 'Auto on' | 'Auto off' | 'Auto paused' {
  if (!f.on) return 'Auto off'
  return f.folder && !f.needsPermission ? 'Auto on' : 'Auto paused'
}

/** Now, refreshed every 30 s so "4 min ago" stays true. */
export function useNow(every = 30_000) {
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), every)
    return () => clearInterval(t)
  }, [every])
  return now
}

/**
 * The standing Sync warning, in full and in a few words: the folder has no
 * Player.log, Chrome won't answer about it or blocks it, or a sync (automatic
 * ones too) couldn't read the log. Both '' when all is well or a Sync is
 * running. While the folder is amiss it is looked at again every 30 s (no
 * read, never asks), so the warning goes once Arena writes the log.
 */
export function useSyncWarning(): { full: string; short: string } {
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
  if (phase === 'reading' || phase === 'parsing' || phase === 'merging') return { full: '', short: '' }
  const facts = { folderState: folder ? logFolder.state : null, problem, autoError: on ? (auto?.lastError ?? null) : null, folder: logFolder.name }
  return { full: syncWarning(facts), short: syncWarningShort(facts) }
}

/** What the top bar and the sync details both say about auto-sync; null without an auto-sync service. */
export function useAutoSyncFacts(): AutoSyncFacts | null {
  const auto = useAutoSync()
  const on = useSettings().autoSync
  const folder = useLogSource() === 'folder'
  const phase = useSyncPhase()
  const { lastSyncedAt } = useSyncState()
  const now = useNow()
  if (!auto) return null
  return { on, folder, busy: phase === 'reading' || phase === 'parsing' || phase === 'merging', needsPermission: auto.paused === 'permission', lastSyncedAt, now }
}

/**
 * Auto-sync in the sync details (opened from the top bar): a switch to turn
 * it on or off (the same setting as Settings › Arena log) and what it is
 * doing. Games arrive when a match ends (the match-end watch); the timed sync
 * is a slow backstop, so there's no countdown. When the last sync was is the
 * line above it, so it isn't said again here.
 */
export function AutoSyncToggle({ facts }: { facts: AutoSyncFacts }) {
  const { settings } = useServices()
  const { on, folder } = facts
  return (
    <div className={`tsync__auto-row ${on ? 'is-on' : ''}`}>
      <button type="button" role="switch" aria-checked={on} className="tsync__switch" onClick={() => settings.set({ autoSync: !on })}>
        <span>Auto-sync</span>
        <span className="tsync__track" aria-hidden="true"><span className="tsync__knob" /></span>
      </button>
      <p className="tsync__auto-state">
        <span data-testid="autosync-state">{autoSyncStatus({ ...facts, lastSyncedAt: null })}</span>
        {on && !folder && <> · <Link to="/app/settings#arena-log" className="tsync__link">Connect</Link></>}
      </p>
    </div>
  )
}
