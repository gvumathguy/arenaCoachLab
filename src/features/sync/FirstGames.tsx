import { FIRST_GAMES } from '../../core/firstGames'
import { sanitize } from '../../core/coachQuota'
import { useAutoSync, useLogFolder, useLogSource, useServices, useSettings, useSyncState } from '../../core/services/appServices'
import { detectOs } from '../../core/services/logSource'
import { PHONE_QUERY, useMediaQuery } from '../../hooks/useMediaQuery'
import { useIsMobile } from '../../hooks/useIsMobile'
import { FirstSyncChecklist } from './FirstSyncChecklist'
import './sync.css'

/** "Watching for new games…" with the last check, while auto-sync watches a folder. */
export function WatchingForGames() {
  const auto = useAutoSync()
  const kind = useLogSource()
  const sync = useSyncState()
  if (!auto?.running || kind !== 'folder') return null
  const last = sync.lastSyncedAt ? ` · last checked ${new Date(sync.lastSyncedAt).toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' })}` : ''
  return (
    <div className="watching" data-testid="watching-for-games">
      <p className="muted">Watching for new games…{last}</p>
    </div>
  )
}

/**
 * The empty dashboard on the player's own data: play a game first, with what
 * is connected and whether auto-sync watches it, then (on a computer) the live
 * first-sync checklist.
 */
export function PlayAGameFirst() {
  const { logs } = useServices()
  const kind = useLogSource()
  const autoSync = useSettings().autoSync
  const folder = useLogFolder()
  const mobile = useIsMobile()
  const narrow = useMediaQuery(PHONE_QUERY)
  const phone = mobile || (narrow && !logs.canPickFolder())
  const text = phone ? FIRST_GAMES.phone
    : kind === 'folder' && folder.state === 'no-log' ? FIRST_GAMES.noLog(sanitize(folder.name, 80), detectOs() === 'mac')
    : kind === 'folder' ? (autoSync ? FIRST_GAMES.watching(logs.label()) : FIRST_GAMES.folderNoAuto(logs.label()))
    : kind === 'files' ? FIRST_GAMES.uploaded(logs.label())
    : FIRST_GAMES.connectFirst
  return (
    <div className="panel-card first-games" data-testid="play-a-game-first">
      <h2 className="panel-card__h">{FIRST_GAMES.title}</h2>
      <p>{text}</p>
      <WatchingForGames />
      {/* A computer: where each setup step stands, with the fix and a button for the one that needs it. */}
      {!phone && <FirstSyncChecklist />}
    </div>
  )
}
