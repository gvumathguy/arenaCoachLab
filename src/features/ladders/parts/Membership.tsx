import type { Ladder } from '../../../core/models'
import { nowMs } from '../../../core/clock'
import { started } from '../../../core/ladders/rules'
import { useServices } from '../../../core/services/appServices'
import { useLadderStatus } from './ladderStatus'
import { useRunsLadder } from './useRunsLadder'
import { RequestDecklist } from './Decklists'

/**
 * Who's on the ladder: requests to join (the organizer, mods and admins
 * approve or decline them).
 * TODO(step 4, manage): join / ask to join and leave for you (rank check,
 * "You'd join N days late"), the invite link, and removing a player.
 */
export function Membership({ ladder }: { ladder: Ladder }) {
  const { ladders } = useServices()
  const { run } = useLadderStatus()
  const runs = useRunsLadder(ladder)
  const pending = ladder.players.filter((p) => p.status === 'pending')
  if (!runs || !pending.length) return null
  const now = nowMs()
  const full = ladder.players.filter((p) => p.status === 'active').length >= ladder.maxPlayers
  // The live app's rule: no approving once a season with an entry deadline has started.
  const closed = full || (started(ladder, now) && !!ladder.joinBy)
  return (
    <div className="ladder-admin">
      <h3 className="ladder-admin__h" id={`req-${ladder.id}`}>Requests to join</h3>
      <ul className="lmatches" aria-labelledby={`req-${ladder.id}`}>
        {pending.map((p) => (
          <li key={p.id} className="lmatch">
            <div className="lmatch__top">
              <span>{p.name}</span>
              <span className="ladder-req__actions">
                <RequestDecklist ladder={ladder} playerId={p.id} name={p.name} />
                <button type="button" className="chip chip--sm" onClick={() => void run(() => ladders.removePlayer(ladder.id, p.id), 'Declined.')}>Decline</button>
                <button type="button" className="chip chip--sm connect__primary" disabled={closed} onClick={() => void run(() => ladders.approve(ladder.id, p.id), 'Added to the ladder.')}>Approve</button>
              </span>
            </div>
          </li>
        ))}
      </ul>
    </div>
  )
}
