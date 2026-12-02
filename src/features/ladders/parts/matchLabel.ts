import type { LadderMatch } from '../../../core/models'
import { matchStatus } from '../../../core/ladders/rules'
import { YOU_ID } from '../../../core/services/ladderService'

/** Why a match counts or not, in the live app's words, shortened (ladder_match_note.dart); confirmed says nothing. */
export function matchLabel(m: LadderMatch, over: ReadonlySet<string>, name: (id: string) => string): string {
  switch (matchStatus(m, over)) {
    case 'pending': return m.arenaMatchId ? 'From the Arena log' : `Waiting for ${m.opponentId === YOU_ID ? 'you' : name(m.opponentId)}`
    case 'disputed': return 'Disputed: not counted'
    case 'over-limit': return 'Over the weekly limit: not counted'
    case 'edited': return 'Corrected by a mod'
    case 'confirmed': return ''
  }
}
