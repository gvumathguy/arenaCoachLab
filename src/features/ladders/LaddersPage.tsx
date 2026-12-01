import { CardArrow } from '../../components/CardArrow'
import { Link } from 'react-router'
import { useLadders } from '../../core/services/appServices'
import '../formats.css'
import '../../components/sheet.css'
import { useState } from 'react'
import { NewLadderSheet } from './LadderSheets'

export function LaddersPage() {
  const ladders = useLadders()
  const [open, setOpen] = useState(false)
  return (
    <section className="container fmt">
      <header className="fmt__head">
        <p className="eyebrow">Ladders</p>
        <h1>Ladders</h1>
        <p className="fmt__lede">Private leagues with friends: standings, each player's record and notes on your matches.</p>
        <button type="button" className="chip chip--sm" onClick={() => setOpen(true)}>+ New ladder</button>
      </header>
      <NewLadderSheet open={open} onClose={() => setOpen(false)} />
      <ul className="cards3" aria-label="Ladders">
        {ladders.map((l) => {
          const you = l.players.find((p) => p.you) ?? l.players[0]
          const rank = [...l.players].sort((a, b) => b.rating - a.rating).findIndex((p) => p.you) + 1
          return (
            <li key={l.id}>
              <Link to={`/app/ladders/${l.id}`} className="fcard card-link"><CardArrow />
                <span className="fcard__top"><span className="fcard__name">{l.name}</span><span className={`badge ${l.ended ? '' : 'badge--live'}`}>{l.ended ? `${l.season} · ended` : l.season}</span></span>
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
