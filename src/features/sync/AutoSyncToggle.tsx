import { Link } from 'react-router'
import { useLogSource, useServices, useSettings } from '../../core/services/appServices'
import type { Countdown } from './useSyncCountdown'

/** What auto-sync is doing, in the words beside its switch (the switch already says "Auto-sync"). */
export function autoSyncStatus(on: boolean, folder: boolean, cd: Countdown | null): string {
  if (!on) return 'Off'
  if (!folder) return 'Needs the folder'
  if (!cd) return 'On'
  if (cd.state === 'paused') return cd.pausedFor === 'permission' ? 'Paused: press Sync to allow access' : 'Paused (tab hidden)'
  return cd.label
}

/**
 * Auto-sync at a glance under the Sync button: a switch to turn it on or off
 * (the same setting as Settings › Arena log) and what it's doing now.
 */
export function AutoSyncToggle({ cd }: { cd: Countdown | null }) {
  const { settings, autoSync } = useServices()
  const on = useSettings().autoSync
  const folder = useLogSource() === 'folder'
  if (!autoSync) return null
  const status = autoSyncStatus(on, folder, cd)
  return (
    <div className={`autosync ${on ? 'is-on' : ''}`}>
      <button type="button" role="switch" aria-checked={on} className="autosync__switch" onClick={() => settings.set({ autoSync: !on })}>
        <span className="autosync__track" aria-hidden="true"><span className="autosync__knob" /></span>
        Auto-sync
      </button>
      <span className="autosync__state" data-testid={cd?.state === 'counting' ? 'sync-countdown' : 'autosync-state'}>{status}</span>
      {on && !folder && <Link to="/app/settings#arena-log" className="autosync__link">Connect</Link>}
    </div>
  )
}
