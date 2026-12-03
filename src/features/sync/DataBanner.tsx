import { Link } from 'react-router'
import { useDataSource, useServices, useSyncState } from '../../core/services/appServices'
import { PRODUCTION } from '../../core/build'
import './sync.css'

/** Says whose games are showing, and switches between demo games and the player's own. */
export function DataBanner() {
  const { decks } = useServices()
  const sync = useSyncState()
  const source = useDataSource()
  if (!decks.setSource) return null
  const hasMine = source === 'player' || !!sync.lastSyncedAt
  if (source === 'player') {
    const when = sync.lastSyncedAt ? new Date(sync.lastSyncedAt).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' }) : null
    return (
      <div className="data-banner">
        <p>Your games from Arena{when ? <span className="muted"> · last synced {when}</span> : null}</p>
        {/* No demo switch on the dashboard in production (owner's decision, 2026-12-03). */}
        {PRODUCTION ? null : <button type="button" className="chip chip--sm" onClick={() => decks.setSource?.('demo')}>Show demo games</button>}
      </div>
    )
  }
  return (
    <div className="data-banner">
      <p><strong>Demo games.</strong> <span className="muted">Sync your Arena log to see your own; it’s read in your browser.</span></p>
      {hasMine ? (
        <button type="button" className="chip chip--sm" onClick={() => decks.setSource?.('player')}>Show my games</button>
      ) : (
        <Link className="chip chip--sm" to="/app/settings#arena-log">How to connect</Link>
      )}
    </div>
  )
}
