import { DETAILED_LOGS } from '../firstGames'
import { syncProblemText } from '../syncProblems'
import type { LiveDraftStatus } from '../services/liveDraft'

/**
 * Why the overlay shows no packs, with what to do (live app: the notice on top
 * of the overlay window). Folder problems use Sync's own words (syncProblems.ts).
 * `fix`: 'reconnect' asks the browser for the folder again in place; 'connect'
 * needs the folder picked (again).
 */
export interface OverlayNotice {
  title: string
  body: string
  fix?: 'reconnect' | 'connect'
}

export const ESTIMATE_NOTE = 'Early estimate: no win rates for this set yet, so cards are ranked by rarity, what they do, their cost and how they fit your picks.'

export function overlayNotice(status: LiveDraftStatus, detailedLogs: boolean | null, o: { folder?: string; mac?: boolean } = {}): OverlayNotice | null {
  switch (status) {
    case 'no-source':
      return { title: 'No log folder connected', body: 'Packs can’t show until the overlay can read Arena’s log. Connect the MTGA folder so the overlay can follow the log as it grows.', fix: 'connect' }
    case 'needs-permission':
      return { title: 'Chrome needs your OK again', body: 'Chrome asks again after a restart before it lets Arena Coach read your log folder, so packs can’t show yet.', fix: 'reconnect' }
    case 'denied':
    case 'stuck':
    case 'no-log':
      return { ...syncProblemText(status, o), fix: 'connect' }
    case 'failed':
      return { title: 'Can’t read Arena’s log right now', body: 'Packs won’t show until it can be read. Reconnect the log folder (Chrome asks again after a restart), then keep this open.', fix: 'reconnect' }
    default:
      if (status === 'watching' && detailedLogs === false) return { title: 'Detailed Logs is off in Arena', body: `Arena isn’t writing your packs to its log, so nothing can show. ${DETAILED_LOGS.how} Picks show here from the next pack.` }
      return null
  }
}
