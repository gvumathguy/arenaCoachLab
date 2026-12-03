import { sanitize } from './coachQuota'

/**
 * Why Sync couldn't read the log folder, in plain words (live app:
 * sync_problem.dart). `still-stuck`: the folder was picked again and the
 * browser still didn't answer.
 */
export type FolderProblem = 'stuck' | 'still-stuck' | 'no-log' | 'failed' | 'denied'

/** Once, after the browser's "Allow" box was answered with a plain Allow (live app's hint). */
export const ALLOW_EVERY_VISIT_TIP = 'Tip: choose “Allow on every visit” and auto-sync keeps working next time.'

/** Under every folder problem: nothing saved was lost. */
export const GAMES_SAFE = 'Your games are safe: everything synced before is still here.'

const quoted = (folder: string | undefined, fallback: string) => `“${sanitize(folder || fallback, 80)}”`

/** Title and explanation for `problem`. `detail` (an error's own text) is cleaned up before it's shown. */
export function syncProblemText(problem: FolderProblem, o: { folder?: string; mac?: boolean; detail?: string } = {}): { title: string; body: string } {
  const name = quoted(o.folder, o.mac ? 'MTGA Logs' : 'MTGA')
  const detail = o.detail ? sanitize(o.detail, 200).trim() : ''
  switch (problem) {
    case 'stuck':
      return {
        title: 'Chrome isn’t answering about your log folder',
        body: `Arena Coach remembers your log folder ${name}, but Chrome never answered when we asked to read it, so nothing synced. Picking the folder again usually fixes it.`,
      }
    case 'still-stuck':
      return {
        title: 'Chrome still can’t open your log folder',
        body: `Chrome picked the folder but didn’t let Arena Coach read it. Quit Chrome completely (${o.mac ? 'Cmd+Q' : 'close every window'}), open it again and press Sync.${o.mac ? ' Also check System Settings › Privacy & Security › Files and Folders › Google Chrome: “Documents Folder” must be on.' : ''}`,
      }
    case 'no-log':
      return {
        title: 'No game log found',
        body: `Your log folder ${name} is connected, but there’s no Player.log in it yet. ${o.mac ? 'Check that Arena’s launch option ends in /Documents/MTGA Logs/Player.log, then quit Arena and start it again. ' : 'Make sure it’s Arena’s MTGA folder, then open Arena. '}Arena writes the log as soon as it starts.`,
      }
    case 'denied':
      return {
        title: 'Couldn’t open your saved log location',
        body: `Chrome is blocking your log folder ${name}, so asking again won’t help. Pick it again, and choose “Allow” when Chrome asks.`,
      }
    case 'failed':
      return {
        title: 'Sync couldn’t read your log',
        body: `Something stopped Sync before it could read your log${detail ? ` (${detail})` : ''}. Pick the folder again, or upload the log instead.`,
      }
  }
}

/** A Sync whose games the browser would not save. `games`: how many (the Sync's own count, as text). */
export function notSavedText(games: string | number | undefined): string {
  const n = Number(games)
  const what = n > 0 ? `${n} ${n === 1 ? 'game' : 'games'}` : 'your latest games'
  return `Couldn’t save ${what}: this browser’s storage is full. They show until you close or reload this page. Download a backup from Export, free some space (Settings › Delete my data, or clear this site’s other data in your browser), then press Sync again.`
}

type WarningFacts = { folderState: 'ok' | 'no-log' | 'stuck' | null; problem?: string | null; autoError?: string | null; folder?: string }

/** Which standing warning applies, most pressing first; null when all is well. */
function warningKind(f: WarningFacts): 'stuck' | 'no-log' | 'denied' | 'failed' | 'not-saved' | 'auto' | null {
  if (f.folderState === 'stuck' || f.problem === 'stuck') return 'stuck'
  if (f.folderState === 'no-log' || f.problem === 'no-log') return 'no-log'
  if (f.problem === 'denied') return 'denied'
  if (f.problem === 'failed') return 'failed'
  if (f.problem === 'not-saved') return 'not-saved'
  return f.autoError ? 'auto' : null
}

/**
 * The standing Sync warning in a sentence (the top bar's sync details, and
 * what a screen reader hears): the connected folder has no Player.log, Chrome
 * stopped answering about it, or a sync (automatic ones included) couldn't
 * read the log. '' when all is well.
 */
export function syncWarning(f: WarningFacts): string {
  const name = f.folder ? quoted(f.folder, '') : 'your log folder'
  switch (warningKind(f)) {
    case 'stuck': return `Chrome isn’t answering about ${name}. Press Sync for the fixes.`
    case 'no-log': return `No Player.log in ${name}. Open Arena so it writes one, or pick Arena’s log folder.`
    case 'denied': return `Chrome has blocked ${name}. Press Sync and pick the folder again.`
    case 'failed': return 'The last sync couldn’t read your log.'
    case 'not-saved': return 'This browser’s storage is full: the last sync’s games were not saved.'
    case 'auto': return `Auto-sync failed: ${sanitize(f.autoError ?? '', 120)}`
    default: return ''
  }
}

/** The same warning in a few words, for the top bar beside the Sync button. '' when all is well. */
export function syncWarningShort(f: WarningFacts): string {
  switch (warningKind(f)) {
    case 'stuck': return 'Log folder not answering'
    case 'no-log': return 'No Player.log found'
    case 'denied': return 'Log folder blocked'
    case 'failed': return 'Last sync failed'
    case 'not-saved': return 'Storage full: not saved'
    case 'auto': return 'Auto-sync failed'
    default: return ''
  }
}
