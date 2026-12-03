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
  // Your season across the ladders still running: how many, your best place, the matches you've played in them.
  const rankOf = (l: (typeof ladders)[number]) => l.players.filter((p) => p.status === 'active').sort(byStanding).findIndex((p) => p.you) + 1
  const running = ladders.filter((l) => !isOver(l, nowMs()) && l.players.some((p) => p.you && p.status === 'active'))
  const best = running.map((l) => ({ name: l.name, rank: rankOf(l) })).filter((x) => x.rank > 0).sort((a, b) => a.rank - b.rank)[0]
  const season = {
    live: running.length,
    best,
    matches: running.reduce((n, l) => { const you = l.players.find((p) => p.you)!; return n + you.wins + you.losses }, 0),
  }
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
      {season.live > 0 && (
        <ul className="ladders-season" aria-label="Your season">
          <li><span className="num">{season.live}</span> {season.live === 1 ? 'ladder running' : 'ladders running'}</li>
          {season.best && <li>Best place <span className="num">#{season.best.rank}</span> in {season.best.name}</li>}
          <li><span className="num">{season.matches}</span> {season.matches === 1 ? 'match' : 'matches'} played this season</li>
        </ul>
      )}
      <ul className="cards3" aria-label="Ladders">
        {ladders.map((l) => {
          const you = l.players.find((p) => p.you && p.status === 'active')
          const rank = rankOf(l)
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
        {/* Fills the grid's empty half with the way to the next ladder. */}
        <li>
          {mayCreate ? (
            <button type="button" className="fcard ladders-new" onClick={() => setOpen(true)}>
              <span className="fcard__name">Create or join a ladder</span>
              <span className="fcard__meta">Start one for your friends, or open an invite link a friend sent you.</span>
            </button>
          ) : (
            <div className="fcard ladders-new">
              <span className="fcard__name">Join a ladder</span>
              <span className="fcard__meta">Open an invite link a friend sent you, and the ladder shows up here.</span>
            </div>
          )}
        </li>
      </ul>
    </section>
  )
}
