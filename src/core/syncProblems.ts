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

/**
 * The one-line warning under Sync, beside the last-sync time: the connected
 * folder has no Player.log, Chrome stopped answering about it, or a sync
 * (automatic ones included) couldn't read the log. '' when all is well.
 */
export function syncWarning(f: { folderState: 'ok' | 'no-log' | 'stuck' | null; problem?: string | null; autoError?: string | null; folder?: string }): string {
  if (f.folderState === 'stuck' || f.problem === 'stuck') return `Chrome isn’t answering about ${f.folder ? quoted(f.folder, '') : 'your log folder'}. Press Sync for the fixes.`
  if (f.folderState === 'no-log' || f.problem === 'no-log') return `No Player.log in ${f.folder ? quoted(f.folder, '') : 'your log folder'}. Open Arena so it writes one, or pick Arena’s log folder.`
  if (f.problem === 'denied') return `Chrome has blocked ${f.folder ? quoted(f.folder, '') : 'your log folder'}. Press Sync and pick the folder again.`
  if (f.problem === 'failed') return 'The last sync couldn’t read your log.'
  if (f.autoError) return `Auto-sync failed: ${sanitize(f.autoError, 120)}`
  return ''
}
