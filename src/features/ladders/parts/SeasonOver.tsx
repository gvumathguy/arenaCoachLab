import { Link } from 'react-router'
import { nowMs } from '../../../core/clock'
import { sanitize } from '../../../core/coachQuota'
import { ladderResult, type LadderResult } from '../../../core/ladders/rules'
import type { Ladder } from '../../../core/models'
import { DeleteLadder, useOwnsLadder } from './Manage'

/** "Winner" / "Tied for first" / "No winner", with the winner line (the live app's winner banner). */
export function WinnerBanner({ result }: { result: LadderResult }) {
  const w = result.winners
  const title = w.length === 0 ? 'No winner' : w.length === 1 ? 'Winner' : 'Tied for first'
  const id = `winner-${result.ladderId}`
  return (
    <section className={`lwinner ${w.length ? 'lwinner--won' : ''}`} aria-labelledby={id}>
      <h2 className="lwinner__label" id={id}>{title}</h2>
      <p className="lwinner__line">{w.length ? sanitize(result.winnerLine, 160) : 'No games were played in this ladder.'}</p>
    </section>
  )
}

/** A finished ladder's page: who won, the way to its results, and (for the organizer or an admin) Delete ladder. */
export function SeasonOver({ ladder }: { ladder: Ladder }) {
  const owns = useOwnsLadder(ladder)
  return (
    <>
      <WinnerBanner result={ladderResult(ladder, ladder.players, ladder.matches, nowMs())} />
      <div className="settings__row">
        <Link className="chip chip--sm connect__primary lresults__link" to={`/app/ladders/${ladder.id}/results`}>Season results</Link>
        {owns && <DeleteLadder ladder={ladder} />}
      </div>
    </>
  )
}
