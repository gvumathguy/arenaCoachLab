import { useEffect, useState } from 'react'
import { sanitize } from '../../core/coachQuota'
import { CONFIG, STAYS_IN_BROWSER } from '../../core/config'
import { useDataSource, useDecks, useServices, useSyncState, useUser } from '../../core/services/appServices'
import { useIsMobile } from '../../hooks/useIsMobile'
import { agoText } from './AutoSyncToggle'
import './sync.css'

const count = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`

/**
 * Settings › Synced from (live app: SyncedFromPanel): which Arena account the
 * synced log belongs to, where and when it was read, and what is saved, so
 * the player knows exactly whose games these are. The names come from the
 * log, so they're cleaned before they're shown. Not for the demo's pretend Sync.
 */
export function SyncedFromPanel() {
  const { decks } = useServices()
  const sync = useSyncState()
  const user = useUser()
  const source = useDataSource()
  const mobile = useIsMobile()
  useDecks()
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 30_000)
    return () => clearInterval(t)
  }, [])
  const from = sync.syncedFrom
  if (from === undefined) return null
  const login = user ? (user.anonymous ? 'Guest' : sanitize(user.email ?? user.displayName ?? '', 120) || '—') : 'Not signed in'
  const mine = source === 'player'
  return (
    <section className="panel-card synced-from" id="synced-from" aria-labelledby="synced-from-h">
      <h2 className="panel-card__h" id="synced-from-h">{from ? 'Synced from' : 'Nothing synced yet'}</h2>
      {!from && (
        <p className="muted">
          {mobile
            ? (CONFIG.accountSync ? 'Sync on the PC or Mac where you play; the Arena account it reads shows up here.' : STAYS_IN_BROWSER)
            : 'After your first sync you’ll see the Arena tag and Wizards account ID found in the log, so you know exactly whose games were saved.'}
        </p>
      )}
      <dl className="synced-from__rows">
        {from && (
          <>
            {/* Whose account it is belongs with the player's own games, never beside the demo's. */}
            {mine && <div><dt>Arena tag</dt><dd>{from.tag ? sanitize(from.tag, 80) : 'Unknown (no login in this log)'}</dd></div>}
            {mine && <div><dt>Wizards account ID</dt><dd className="synced-from__id">{from.id ? sanitize(from.id, 80) : '—'}</dd></div>}
            <div><dt>Captured on</dt><dd>This browser · {agoText(from.at, Math.max(now, Date.parse(from.at)))} · {count(from.logs, 'log file')}</dd></div>
            {mine && (
              <div>
                <dt>Saved in this browser</dt>
                <dd>{count(decks.allMatches().length, 'match', 'matches')} · {count(decks.listDecks().length, 'deck')}{sync.lastAdded > 0 ? ` (+${sync.lastAdded} last sync)` : ''}</dd>
              </div>
            )}
          </>
        )}
        <div><dt>Arena Coach login</dt><dd>{login}</dd></div>
      </dl>
    </section>
  )
}
