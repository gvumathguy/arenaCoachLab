import { Link } from 'react-router'
import { ManaPips } from '../../../components/ManaPips'
import type { Ladder } from '../../../core/models'
import { byStanding, showRating } from '../../../core/ladders/rules'

/** The active players, best first. */
export function Standings({ ladder }: { ladder: Ladder }) {
  const standings = ladder.players.filter((p) => p.status === 'active').sort(byStanding)
  return (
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
  )
}
