import { FIRST_GAMES } from '../../core/firstGames'
import { useLogSource, useServices, useSettings, useSyncState } from '../../core/services/appServices'
import { PHONE_QUERY, useMediaQuery } from '../../hooks/useMediaQuery'
import { ConnectLog } from './ConnectLog'
import { useSyncCountdown } from './useSyncCountdown'
import './sync.css'

/** "Watching for new games…" with the last check and the countdown bar, while auto-sync watches a folder. */
export function WatchingForGames() {
  const cd = useSyncCountdown()
  const sync = useSyncState()
  if (!cd) return null
  const last = sync.lastSyncedAt ? ` · last checked ${new Date(sync.lastSyncedAt).toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' })}` : ''
  return (
    <div className="watching" data-testid="watching-for-games">
      <p className="muted">Watching for new games…{last}</p>
      <div className={`sync__countdown is-${cd.state}`} title={cd.label} aria-hidden="true">
        <span key={cd.state === 'counting' ? 'c' : cd.state} style={{ transform: `scaleX(${cd.state === 'counting' ? cd.fraction : cd.state === 'syncing' ? 1 : 0})` }} />
      </div>
    </div>
  )
}

/** The empty dashboard on the player's own data: play a game first, with what is connected and whether auto-sync watches it. */
export function PlayAGameFirst() {
  const { logs } = useServices()
  const kind = useLogSource()
  const autoSync = useSettings().autoSync
  const phone = useMediaQuery(PHONE_QUERY) && !logs.canPickFolder()
  const text = phone ? FIRST_GAMES.phone
    : kind === 'folder' ? (autoSync ? FIRST_GAMES.watching(logs.label()) : FIRST_GAMES.folderNoAuto(logs.label()))
    : kind === 'files' ? FIRST_GAMES.uploaded(logs.label())
    : FIRST_GAMES.connectFirst
  return (
    <div className="panel-card first-games" data-testid="play-a-game-first">
      <h2 className="panel-card__h">{FIRST_GAMES.title}</h2>
      <p>{text}</p>
      <WatchingForGames />
      {!phone && kind !== 'folder' && <ConnectLog compact />}
    </div>
  )
}
