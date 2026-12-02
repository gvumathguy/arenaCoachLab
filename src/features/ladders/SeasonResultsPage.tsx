import { Link, Navigate, useParams } from 'react-router'
import { RungsArt } from '../../components/HeaderArt'
import { PageHeader } from '../../components/PageHeader'
import { nowMs } from '../../core/clock'
import { sanitize } from '../../core/coachQuota'
import { formatsOf, isOver, ladderResult, scoringLabel, showRating } from '../../core/ladders/rules'
import { useLadders, useServices } from '../../core/services/appServices'
import '../../components/chip.css'
import '../analysis/analysis.css'
import '../formats.css'
import './ladders.css'
import { LadderNotFound } from './LadderNotFound'
import { DiscordPreview } from './parts/DiscordPreview'
import { WinnerBanner } from './parts/SeasonOver'

/** A finished season: who won, the final standings, and the recap the live app would post to Discord. */
export function SeasonResultsPage() {
  const { ladderId = '' } = useParams()
  const { ladders } = useServices()
  const ladder = useLadders().find((l) => l.id === ladderId)
  if (!ladder) return <LadderNotFound />
  const now = nowMs()
  // A season still running has no results yet.
  if (!isOver(ladder, now)) return <Navigate to={`/app/ladders/${ladder.id}`} replace />
  const result = ladderResult(ladder, ladder.players, ladder.matches, now)
  const name = sanitize(ladder.name, 60)
  return (
    <section className="container fmt">
      <Link className="matchp__back" to={`/app/ladders/${ladder.id}`}><span aria-hidden="true">←</span> {name}</Link>
      <PageHeader title={name} sub={<>{sanitize(ladder.season, 40)} · final results</>} art={<RungsArt />} />
      <WinnerBanner result={result} />
      <div className="panel-card">
        <h2 className="panel-card__h">Final standings</h2>
        <p className="muted lresults__facts">{formatsOf(ladder).join(' → ')} · Best of {ladder.bestOf} · {scoringLabel(ladder.scoring)} · {result.matches} match{result.matches === 1 ? '' : 'es'} counted</p>
        <div className="a-table-wrap">
          <table className="a-table" aria-label="Final standings">
            <thead><tr><th scope="col">Place</th><th scope="col">Player</th><th scope="col">Record</th><th scope="col">Rating</th></tr></thead>
            <tbody>
              {result.places.map((p) => (
                <tr key={p.id} className={p.id === ladder.players.find((x) => x.you)?.id ? 'is-you' : ''}>
                  <td className="num">{p.place}</td>
                  <td><Link to={`/app/ladders/${ladder.id}/players/${p.id}`}>{sanitize(p.name, 60)}</Link></td>
                  <td className="num">{p.wins}–{p.losses}</td>
                  <td className="num">{showRating(ladder.scoring, p.rating)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
      <DiscordPreview ladder={ladder} link={ladders.inviteLink(ladder.id, '')} />
    </section>
  )
}
