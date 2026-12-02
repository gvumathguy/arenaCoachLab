import { ladderEntriesLine } from '../../../core/ladders/matchNote'
import type { Ladder } from '../../../core/models'
import { useServices } from '../../../core/services/appServices'
import { useLadderStatus } from './ladderStatus'
import { useNames } from './memberShared'
import { useRunsLadder } from './useRunsLadder'

/**
 * Disputed matches, for the organizer, mods and admins (raised ones first):
 * throw one out, or count one player's entry. Correcting any other match is
 * the pencil on its row in Matches.
 */
export function ModDisputes({ ladder }: { ladder: Ladder }) {
  const { ladders } = useServices()
  const { run } = useLadderStatus()
  const nameOf = useNames(ladder)
  const runs = useRunsLadder(ladder)
  const disputed = ladder.matches.filter((m) => m.status === 'disputed').sort((a, b) => (a.escalatedBy ? 0 : 1) - (b.escalatedBy ? 0 : 1))
  if (!runs || !disputed.length) return null
  const id = `disputed-${ladder.id}`
  return (
    <div className="ladder-inbox">
      <h3 className="ladder-admin__h" id={id}>Disputed matches</h3>
      <ul className="lmatches" aria-labelledby={id}>
        {disputed.map((m) => (
          <li key={m.id} className="lmatch ladder-item">
            <div className="ladder-item__text">
              <span>{ladderEntriesLine(m, nameOf)}</span>
              {m.escalatedBy && <span className="ladder-item__sub">Raised to the mods by {nameOf(m.escalatedBy)}</span>}
            </div>
            <div className="ladder-item__actions">
              <button type="button" className="chip chip--sm" onClick={() => void run(() => ladders.deleteMatch(ladder.id, m.id), 'Thrown out.')}>Throw out</button>
              <button type="button" className="chip chip--sm connect__primary" onClick={() => void run(() => ladders.confirm(ladder.id, m.id, true), 'Counted.')}>Count {nameOf(m.reporterId)}’s</button>
              {m.claimWinnerId && m.claimScore && (
                <button type="button" className="chip chip--sm connect__primary" onClick={() => void run(() => ladders.editMatch(ladder.id, m.id, { winnerId: m.claimWinnerId!, score: m.claimScore! }), 'Counted.')}>Count {nameOf(m.opponentId)}’s</button>
              )}
            </div>
          </li>
        ))}
      </ul>
    </div>
  )
}
