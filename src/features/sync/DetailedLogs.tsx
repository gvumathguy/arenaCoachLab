import { DETAILED_LOGS } from '../../core/firstGames'
import { useSyncState } from '../../core/services/appServices'
import './sync.css'

/** One line on whether Arena's Detailed Logs is on, from the newest log Sync read (or how to turn it on). */
export function DetailedLogsStatus() {
  const sync = useSyncState()
  if (sync.detailedLogs === undefined) return null // the demo's pretend Sync
  const d = sync.detailedLogs
  return (
    <p className={`detailed detailed--${d ?? 'unknown'}`} data-testid="detailed-logs-status">
      <span className="detailed__dot" aria-hidden="true" />
      <span>
        {d === 'on' ? DETAILED_LOGS.on : d === 'off' ? <><strong>{DETAILED_LOGS.off}</strong> {DETAILED_LOGS.how}</> : <>{DETAILED_LOGS.unknown} {DETAILED_LOGS.how}</>}
      </span>
    </p>
  )
}

/**
 * On the dashboard when the newest log says Detailed Logs is off: older games
 * may still import, but nothing new is recorded until it's turned back on.
 */
export function DetailedLogsNotice() {
  const sync = useSyncState()
  if (sync.detailedLogs !== 'off' || sync.problem === 'no-detailed-logs') return null
  return (
    <div className="sync-problem" role="alert" data-testid="detailed-logs-off">
      <p><strong>{DETAILED_LOGS.off}</strong> {DETAILED_LOGS.how} Games played before that still count.</p>
    </div>
  )
}
