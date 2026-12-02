import { useState } from 'react'
import { Sheet } from '../../../components/Sheet'
import { resultBy } from '../../../core/ladders/rules'
import type { Ladder, LadderMatch } from '../../../core/models'
import { YOU_ID } from '../../../core/services/ladderService'
import { Choice } from './memberParts'
import { useNames } from './memberShared'

type Result = { winnerId: string; score: string }

/**
 * Who won and the score of one match (the live app's edit-match dialog).
 * `mode` "player": one of the two players enters the result as they saw it,
 * starting from their own entry. "mod": the organizer, a mod or an admin
 * corrects it, and may remove the match.
 */
export function EnterResultSheet({ ladder, match, mode, onClose, onSave, onRemove }: {
  ladder: Ladder
  /** The match being entered; null: closed. */
  match: LadderMatch | null
  mode: 'player' | 'mod'
  onClose: () => void
  onSave: (match: LadderMatch, result: Result) => void
  onRemove?: (match: LadderMatch) => void
}) {
  return (
    <Sheet open={!!match} title={mode === 'player' ? 'Enter your result' : 'Correct this result'} onClose={onClose}>
      {match && <Form key={match.id} ladder={ladder} match={match} mode={mode} onClose={onClose} onSave={onSave} onRemove={onRemove} />}
    </Sheet>
  )
}

function Form({ ladder, match: m, mode, onClose, onSave, onRemove }: { ladder: Ladder; match: LadderMatch; mode: 'player' | 'mod'; onClose: () => void; onSave: (match: LadderMatch, result: Result) => void; onRemove?: (match: LadderMatch) => void }) {
  const nameOf = useNames(ladder)
  const player = mode === 'player'
  const start = player ? resultBy(m, YOU_ID) : { winnerId: m.winnerId, score: m.score }
  // A player with no entry yet picks the winner themselves: nothing is chosen for them.
  const [winner, setWinner] = useState(start?.winnerId ?? '')
  const [score, setScore] = useState(ladder.bestOf === 3 ? (start?.score === '2-0' ? '2-0' : '2-1') : '1-0')
  const changed = player || winner !== m.winnerId || score !== m.score
  return (
    <>
      <Choice legend="Who won?" value={winner} onChange={setWinner} options={[{ value: m.reporterId, label: nameOf(m.reporterId) }, { value: m.opponentId, label: nameOf(m.opponentId) }]} />
      {ladder.bestOf === 3 && <Choice legend="Games" value={score} onChange={setScore} options={[{ value: '2-0', label: '2–0' }, { value: '2-1', label: '2–1' }]} />}
      <p className="ladder-sheet__note">
        {player
          ? 'If both of you enter the same result it counts. If they differ, the match waits (not counted) until you agree, or a mod settles it.'
          : 'The corrected result counts at once and shows as “Corrected by a mod”. Standings and ratings are worked out again from every match.'}
      </p>
      <div className="sheet__actions">
        {!player && onRemove && <button type="button" className="chip chip--sm settings__yes grow" onClick={() => onRemove(m)}>Remove match</button>}
        <button type="button" className="chip chip--sm" onClick={onClose}>Cancel</button>
        <button type="button" className="chip chip--sm connect__primary" disabled={!winner || (!changed && m.status === 'confirmed')} onClick={() => onSave(m, { winnerId: winner, score })}>Save</button>
      </div>
    </>
  )
}
