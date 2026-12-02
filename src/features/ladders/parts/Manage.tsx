import { useState } from 'react'
import type { Ladder } from '../../../core/models'
import { useServices } from '../../../core/services/appServices'
import { useLadderStatus } from './ladderStatus'
import { useRunsLadder } from './useRunsLadder'

/**
 * The organizer's, mods' and admins' controls: add a player, end the season.
 * TODO(step 4, manage): mods (organizer only), Start season, pause / resume,
 * lock entries, late penalty and weekly limit, removing a player, Edit ladder
 * and Delete ladder.
 */
export function Manage({ ladder }: { ladder: Ladder }) {
  const { ladders } = useServices()
  const { run } = useLadderStatus()
  const runs = useRunsLadder(ladder)
  const [player, setPlayer] = useState('')
  const [ending, setEnding] = useState(false)
  if (!runs) return null
  return (
    <div className="ladder-admin">
      <form className="settings__row" onSubmit={(e) => { e.preventDefault(); const n = player.trim(); void run(() => ladders.addPlayer(ladder.id, n), `${n} joined.`); setPlayer('') }}>
        <label className="field ladder-admin__grow"><span>Add a player</span><input value={player} onChange={(e) => setPlayer(e.target.value)} placeholder="Their Arena name" /></label>
        <button type="submit" className="chip chip--sm" disabled={!player.trim()}>Add</button>
      </form>
      {!ending ? (
        <button type="button" className="chip chip--sm" onClick={() => setEnding(true)}>End ladder…</button>
      ) : (
        <div className="settings__row">
          <span>End {ladder.name}? Standings freeze for everyone.</span>
          <button type="button" className="chip chip--sm settings__yes" onClick={() => void run(() => ladders.setStatus(ladder.id, 'ended'), 'Season ended.')}>End it</button>
          <button type="button" className="chip chip--sm" onClick={() => setEnding(false)}>Keep going</button>
        </div>
      )}
    </div>
  )
}
