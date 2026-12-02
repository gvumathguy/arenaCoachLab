import { sanitize } from './coachQuota'
import { CONFIG, STAYS_IN_BROWSER } from './config'
import { LOG_PATHS } from './services/logSource'

/**
 * The first-sync checklist, ported from the live app (features/setup/
 * first_sync_check.dart): where each setup step stands, what happened, and
 * exactly what to do when a step failed or is next. Pure, so the rules are
 * tested without a browser.
 */
export type SetupState = 'done' | 'failed' | 'current' | 'todo'
export type SetupAction = 'openInChrome' | 'connect' | 'reconnect' | 'checkAgain' | 'howTo'

export interface SetupItem {
  id: 'computer' | 'folder' | 'log' | 'detailed' | 'games'
  title: string
  state: SetupState
  detail?: string
  fix?: string
  /** The button this step offers when it is next or failed. */
  action?: SetupAction
}

/** What the checklist reads. */
export interface SetupFacts {
  phone?: boolean
  /** The browser can keep a folder connected (Chrome, Edge). */
  folderSupported?: boolean
  mac?: boolean
  /** A folder is connected and the browser lets us read it. */
  connected?: boolean
  /** A folder is remembered, but the browser won't read it until the player acts. */
  needsReconnect?: boolean
  /** With `needsReconnect`: the browser blocks the folder (asking again won't help). */
  denied?: boolean
  /** With `needsReconnect`: Chrome never answers about the folder. */
  stuck?: boolean
  noLog?: boolean
  folderName?: string
  /** Arena's Detailed Logs as the newest log shows it; undefined before any read. */
  detailedLogs?: boolean
  autoSync?: boolean
  games?: number
  /** Why the last sync couldn't read the log. */
  syncError?: string
  /** Synced games follow the account to other devices (default: `CONFIG.accountSync`). */
  accountSync?: boolean
}

/** Where auto-sync and the folder are changed. */
export const AUTO_SYNC_PLACE = 'Settings › Arena log'

/** For browsers that can't keep a folder connected (live app: autoSyncNeedsChrome). */
export const AUTO_SYNC_NEEDS_CHROME =
  'Auto-sync needs Google Chrome. Open Arena Coach in Chrome to sync automatically. In this browser you can still press “Upload log” to sync by hand after you play.'

/** Turning on Detailed Logs, exactly where. */
export const DETAILED_LOGS_FIX =
  'Open Arena. Click the gear icon in the top-right corner → Options → Account. Tick “Detailed Logs (Plugin Support)”. Then quit Arena completely and open it again.'

export const SETUP_ACTION_LABEL: Record<SetupAction, string> = {
  connect: 'Connect log folder',
  reconnect: 'Reconnect',
  checkAgain: 'Check again',
  howTo: 'Show me how',
  openInChrome: 'How to switch',
}

/**
 * The first-sync steps, in order. The first step that isn't done is the
 * current one; a step that was tried and didn't work is failed, with its fix.
 */
export function firstSyncSteps(f: SetupFacts): SetupItem[] {
  const items: SetupItem[] = []
  const games = f.games ?? 0
  const haveGames = games > 0
  const folderSupported = f.folderSupported ?? true
  // The folder's name comes from the player's disk: cleaned before it's shown.
  const name = sanitize(f.folderName || (f.mac ? 'MTGA Logs' : 'MTGA'), 80)

  // 1. A computer whose browser can keep a folder connected.
  if (f.phone) {
    items.push({
      id: 'computer',
      title: 'Open Arena Coach on your computer',
      state: 'failed',
      detail: 'Arena keeps its game log only on a Windows PC or a Mac, so phones and tablets can’t sync.',
      fix: (f.accountSync ?? CONFIG.accountSync)
        ? 'On the computer where you play Arena, go to arenacoach.io in Google Chrome and sign in with this account. Your games then show up here too.'
        : STAYS_IN_BROWSER,
    })
  } else if (!folderSupported) {
    items.push({
      id: 'computer',
      title: 'Use Google Chrome or Microsoft Edge',
      state: haveGames ? 'done' : 'failed',
      detail: 'This browser can’t keep Arena’s log folder connected, so it can’t sync by itself.',
      fix: haveGames ? undefined : AUTO_SYNC_NEEDS_CHROME,
      action: haveGames ? undefined : 'openInChrome',
    })
  } else {
    items.push({ id: 'computer', title: 'Computer and browser', state: 'done', detail: `${f.mac ? 'Mac' : 'Windows PC'} with a browser that can connect a folder.` })
  }

  // 2. The log folder.
  if (!f.phone && folderSupported) {
    const connected = !!f.connected && !f.needsReconnect
    items.push({
      id: 'folder',
      title: f.mac ? 'Connect your Documents › MTGA Logs folder' : 'Connect Arena’s log folder',
      state: connected ? 'done' : f.needsReconnect ? 'failed' : 'todo',
      detail: connected
        ? `Connected: ${name}. Auto-sync is ${f.autoSync === false ? 'off (turn it on' : 'on (change it'} in ${AUTO_SYNC_PLACE}).`
        : f.stuck
          ? `Chrome stopped answering about “${name}”, so Arena Coach can’t read it.`
          : f.denied
            ? `Chrome has blocked “${name}”, so Arena Coach can’t read it.`
            : f.needsReconnect
              ? `Chrome needs your OK again for “${name}” (it asks after the browser restarts).`
              : f.mac
                ? 'On a Mac, Arena first has to write its log into Documents › MTGA Logs (Chrome can’t open Arena’s own folder). “Show me how” walks you through it, with copy buttons.'
                : `The folder is ${LOG_PATHS.windows.replaceAll('\\', ' › ')}.`,
      fix: connected
        ? undefined
        : f.stuck
          ? 'Click “Reconnect” and pick the folder again. If that doesn’t work, quit Chrome completely, open it again and try once more.'
          : f.denied
            ? 'Click “Reconnect” and pick the folder again, then choose “Allow” in Chrome’s box.'
            : f.needsReconnect
              ? 'Click “Reconnect”, then “Allow” in Chrome’s box.'
              : f.mac
                ? 'Set up Arena’s launch option, start Arena, then click “Connect log folder” and pick Documents › MTGA Logs.'
                : 'Click “Connect log folder”. In the folder window, paste the path into the address bar at the top, press Enter, click “Select Folder”, then “View files”.',
      action: connected ? undefined : f.needsReconnect ? 'reconnect' : 'connect',
    })

    // 3. Arena's log is in that folder.
    if (connected) {
      const broken = !haveGames && (!!f.noLog || !!f.syncError)
      items.push({
        id: 'log',
        title: 'Find Arena’s game log',
        state: broken ? 'failed' : 'done',
        detail: !broken ? `Player.log found in ${name}.` : f.noLog ? `There’s no Player.log in “${name}” yet.` : sanitize(f.syncError ?? '', 300),
        fix: !broken
          ? undefined
          : f.noLog
            ? f.mac
              ? 'Check that Arena’s launch option ends in …/Documents/MTGA Logs/Player.log with your own Mac user name, then quit Arena and start it again.'
              : 'Open Arena once so it writes the log. If it still says this, you picked the wrong folder: click “Connect log folder” and choose the MTGA folder (AppData › LocalLow › Wizards Of The Coast › MTGA).'
            : 'Click “Check again”. If it keeps failing, use “Upload log” after you play.',
        action: !broken ? undefined : f.noLog ? 'connect' : 'checkAgain',
      })
    }
  }

  // 4. Detailed Logs in Arena.
  const detailedOk = haveGames || f.detailedLogs === true
  items.push({
    id: 'detailed',
    title: 'Turn on Detailed Logs in Arena',
    state: detailedOk ? 'done' : f.detailedLogs === false ? 'failed' : 'todo',
    detail: detailedOk ? 'Arena is recording your games.' : f.detailedLogs === false ? 'Arena’s log has no game details, so Detailed Logs looks off.' : 'Arena only records your games when this is on.',
    fix: detailedOk ? undefined : DETAILED_LOGS_FIX,
    action: !detailedOk && f.detailedLogs === false ? 'checkAgain' : undefined,
  })

  // 5. The first games.
  items.push({
    id: 'games',
    title: 'Play a game',
    state: haveGames ? 'done' : 'todo',
    detail: haveGames ? `${games} game${games === 1 ? '' : 's'} synced. You’re all set.` : 'Finish one game in Arena. It shows up here when the match ends.',
  })

  // The first step not done (and not failed) is the one to do now.
  const open = items.find((i) => i.state !== 'done')
  if (open && open.state === 'todo') {
    open.state = 'current'
    if (open.id === 'games') open.fix = undefined
    open.action ??= open.id === 'detailed' ? 'howTo' : undefined
  }
  return items
}
