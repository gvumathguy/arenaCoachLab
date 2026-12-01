import { CardArrow } from '../../components/CardArrow'
import { Link } from 'react-router'
import { useLadders } from '../../core/services/appServices'
import '../formats.css'

export function LaddersPage() {
  const ladders = useLadders()
  return (
    <section className="container fmt">
      <header className="fmt__head">
        <p className="eyebrow">Ladders</p>
        <h1>Ladders</h1>
        <p className="fmt__lede">Private leagues with friends: standings, each player's record and notes on your matches.</p>
      </header>
      <ul className="cards3" aria-label="Ladders">
        {ladders.map((l) => {
          const you = l.players.find((p) => p.you)!
          const rank = [...l.players].sort((a, b) => b.rating - a.rating).findIndex((p) => p.you) + 1
          return (
            <li key={l.id}>
              <Link to={`/app/ladders/${l.id}`} className="fcard card-link"><CardArrow />
                <span className="fcard__top"><span className="fcard__name">{l.name}</span><span className="badge badge--live">{l.season}</span></span>
                <span className="fcard__meta">{l.players.length} players · {l.matches.length} matches</span>
                <span className="fcard__stats"><span>You: #{rank} · {you.wins}–{you.losses}</span><span className="fcard__big num">{you.rating}</span></span>
              </Link>
            </li>
          )
        })}
      </ul>
    </section>
  )
}
