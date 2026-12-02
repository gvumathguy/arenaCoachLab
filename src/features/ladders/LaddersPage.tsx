import { CardArrow } from '../../components/CardArrow'
import { PageHeader } from '../../components/PageHeader'
import { RungsArt } from '../../components/HeaderArt'
import { Link } from 'react-router'
import { useLadders, useServices } from '../../core/services/appServices'
import '../formats.css'
import './ladders.css'
import '../../components/sheet.css'
import { useState } from 'react'
import { CreateLadderSheet } from './LadderSheets'
import { ReadyToPlay } from '../social/ReadyToPlay'
import { nowMs } from '../../core/clock'
import { byStanding, isOver, showRating } from '../../core/ladders/rules'

export function LaddersPage() {
  const ladders = useLadders()
  // Admins and Organizers (the demo user is one); the running limit is said in the sheet.
  const mayCreate = useServices().ladders.mayCreate()
  const [open, setOpen] = useState(false)
  return (
    <section className="container fmt">
      <PageHeader
        title="Ladders"
        lede="Private leagues with friends: standings and each player's record."
        art={<RungsArt />}
      >
        {/* Ready to play lives with the friends you'd play: here, not on the Dashboard. */}
        <div className="ladders__actions"><ReadyToPlay />{mayCreate && <button type="button" className="chip chip--sm connect__primary" onClick={() => setOpen(true)}>Create ladder</button>}</div>
      </PageHeader>
      <CreateLadderSheet open={open} onClose={() => setOpen(false)} />
      <ul className="cards3" aria-label="Ladders">
        {ladders.map((l) => {
          const you = l.players.find((p) => p.you && p.status === 'active')
          const rank = l.players.filter((p) => p.status === 'active').sort(byStanding).findIndex((p) => p.you) + 1
          const ended = isOver(l, nowMs())
          return (
            <li key={l.id}>
              <Link to={`/app/ladders/${l.id}`} className="fcard card-link"><CardArrow />
                <span className="fcard__top"><span className="fcard__name">{l.name}</span><span className={`badge ${ended ? '' : 'badge--live'}`}>{ended ? `${l.season} · ended` : l.season}</span></span>
                <span className="fcard__meta">{l.players.filter((p) => p.status === 'active').length} players · {l.matches.length} matches</span>
                {you && <span className="fcard__stats"><span>You: #{rank} · {you.wins}–{you.losses}</span><span className="fcard__big num">{showRating(l.scoring, you.rating)}</span></span>}
              </Link>
            </li>
          )
        })}
      </ul>
    </section>
  )
}
