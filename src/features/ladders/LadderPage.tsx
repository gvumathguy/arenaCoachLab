import { PageHeader } from '../../components/PageHeader'
import { RungsArt } from '../../components/HeaderArt'
import { Link, useParams } from 'react-router'
import { ManaPips } from '../../components/ManaPips'
import { useLadders } from '../../core/services/appServices'
import '../../components/chip.css'
import '../analysis/analysis.css'
import '../formats.css'
import './ladders.css'
import '../../components/sheet.css'
import { LadderAdmin } from './LadderSheets'
import { LadderNotFound } from './LadderNotFound'
import { nowMs } from '../../core/clock'
import { byStanding, involves, isOver, matchTime, showRating } from '../../core/ladders/rules'
import { YOU_ID } from '../../core/services/ladderService'

const DAY = new Intl.DateTimeFormat(undefined, { month: 'short', day: 'numeric' })

export function LadderPage() {
  const { ladderId = '' } = useParams()
  const ladder = useLadders().find((l) => l.id === ladderId)
  if (!ladder) return <LadderNotFound />
  const name = (id: string) => ladder.players.find((p) => p.id === id)?.name ?? id
  const standings = ladder.players.filter((p) => p.status === 'active').sort(byStanding)
  const yours = ladder.matches.filter((m) => involves(m, YOU_ID))
  return (
    <section className="container fmt">
      <Link className="matchp__back" to="/app/ladders"><span aria-hidden="true">←</span> Ladders</Link>
      <PageHeader title={ladder.name} sub={<>{ladder.season}{isOver(ladder, nowMs()) ? ' · ended' : ''}</>} art={<RungsArt />} />
      <div className="panel-card">
        <h2 className="panel-card__h">Standings</h2>
        <div className="a-table-wrap">
          <table className="a-table" aria-label="Standings">
            <thead><tr><th scope="col">#</th><th scope="col">Player</th><th scope="col">Deck</th><th scope="col">Record</th><th scope="col">Rating</th></tr></thead>
            <tbody>
              {standings.map((p, i) => (
                <tr key={p.id} className={p.you ? 'is-you' : ''}>
                  <td className="num">{i + 1}</td>
                  <td><Link to={`/app/ladders/${ladder.id}/players/${p.id}`}>{p.name}</Link>{p.you && <span className="badge badge--live" style={{ marginLeft: 8 }}>You</span>}</td>
                  <td><ManaPips colors={p.colors} size={14} /> {p.deckName}</td>
                  <td className="num">{p.wins}–{p.losses}</td>
                  <td className="num" data-rating>{showRating(ladder.scoring, p.rating)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
      <div className="panel-card">
        <h2 className="panel-card__h">Manage</h2>
        <LadderAdmin key={`${ladder.id}-${ladder.players.length}`} ladder={ladder} />
      </div>
      <div className="panel-card">
        <h2 className="panel-card__h">Your matches</h2>
        <ul className="lmatches">
          {yours.map((m) => <YourMatch key={m.id} label={`${name(m.reporterId)} vs ${name(m.opponentId)}`} won={m.winnerId === YOU_ID} when={`${m.status === 'confirmed' ? '' : `${m.status} · `}${DAY.format(new Date(matchTime(m)))}`} />)}
        </ul>
      </div>
    </section>
  )
}

function YourMatch({ label, won, when }: { label: string; won: boolean; when: string }) {
  return (
    <li className="lmatch">
      <div className="lmatch__top"><span className={`res res--${won ? 'w' : 'l'}`}>{won ? 'Win' : 'Loss'}</span><span>{label}</span><span className="muted">{when}</span></div>
    </li>
  )
}
