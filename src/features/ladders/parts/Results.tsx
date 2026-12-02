import { useState } from 'react'
import type { Ladder } from '../../../core/models'
import { nowMs } from '../../../core/clock'
import { takesMatches, validScores } from '../../../core/ladders/rules'
import { useServices } from '../../../core/services/appServices'
import { YOU_ID } from '../../../core/services/ladderService'
import { useLadderStatus } from './ladderStatus'

/**
 * Record a result against another player.
 * TODO(step 4, results): the score for best-of-3, picking the match from your
 * Arena log, confirm / different result for results against you, disputes
 * (agree with theirs, change mine, ask a mod), and a mod's edit, count-one-side
 * or throw out, and delete.
 */
export function Results({ ladder }: { ladder: Ladder }) {
  const { ladders } = useServices()
  const { run } = useLadderStatus()
  const opponents = ladder.players.filter((p) => !p.you && p.status === 'active')
  const [opp, setOpp] = useState(opponents[0]?.id ?? '')
  const [winner, setWinner] = useState<'you' | 'them'>('you')
  const playing = ladder.players.some((p) => p.you && p.status === 'active')
  const name = (id: string) => ladder.players.find((p) => p.id === id)?.name ?? '—'
  if (!playing || !opponents.length || !takesMatches(ladder, nowMs())) return null
  return (
    <form className="settings__row" onSubmit={(e) => {
      e.preventDefault()
      const o = opponents.some((p) => p.id === opp) ? opp : opponents[0].id
      const w = winner === 'you' ? YOU_ID : o
      void run(() => ladders.reportMatch(ladder.id, { opponentId: o, winnerId: w, score: validScores(ladder.bestOf)[0] }), `Recorded: ${name(w)} won. It counts once ${name(o)} confirms.`)
    }}>
      <label className="field"><span>Opponent</span><select value={opp} onChange={(e) => setOpp(e.target.value)}>{opponents.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</select></label>
      <label className="field"><span>Winner</span><select value={winner} onChange={(e) => setWinner(e.target.value as 'you' | 'them')}><option value="you">You</option><option value="them">{name(opp)}</option></select></label>
      <button type="submit" className="chip chip--sm connect__primary">Record result</button>
    </form>
  )
}
