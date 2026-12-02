import { Link, useParams } from 'react-router'
import { PageHeader } from '../../components/PageHeader'
import { deckWash } from '../../core/mana'
import { ManaPips } from '../../components/ManaPips'
import { useLadders } from '../../core/services/appServices'
import { LadderNotFound } from './LadderNotFound'
import { involves, matchTime, showRating } from '../../core/ladders/rules'
import '../formats.css'
import './ladders.css'

const DAY = new Intl.DateTimeFormat(undefined, { month: 'short', day: 'numeric' })

export function PlayerPage() {
  const { ladderId = '', playerId = '' } = useParams()
  const ladder = useLadders().find((l) => l.id === ladderId)
  const p = ladder?.players.find((x) => x.id === playerId)
  if (!ladder) return <LadderNotFound />
  if (!p) return <LadderNotFound title="Player not found" back={`/app/ladders/${ladder.id}`} backLabel={ladder.name} />
  const name = (id: string) => ladder.players.find((x) => x.id === id)?.name ?? id
  const log = ladder.matches.filter((m) => involves(m, p.id))
  return (
    <section className="container fmt">
      <Link className="matchp__back" to={`/app/ladders/${ladder.id}`}><span aria-hidden="true">←</span> {ladder.name}</Link>
      <PageHeader title={p.name} sub={<><ManaPips colors={p.colors} size={14} /> {p.deckName}{p.you ? ' · You' : ''}</>} wash={p.colors.length ? deckWash(p.colors) : undefined} />
      <div className="panel-card">
        <dl className="profile" style={{ gridTemplateColumns: 'repeat(3, minmax(0, 1fr))' }}>
          <div><dt>Record</dt><dd className="num">{p.wins}–{p.losses}</dd></div>
          <div><dt>Rating</dt><dd className="num">{showRating(ladder.scoring, p.rating)}</dd></div>
          <div><dt>Matches</dt><dd className="num">{log.length}</dd></div>
        </dl>
      </div>
      <div className="panel-card">
        <h2 className="panel-card__h">Match log</h2>
        <ul className="lmatches" aria-label="Match log">
          {log.map((m) => {
            const opp = m.reporterId === p.id ? m.opponentId : m.reporterId
            return (
              <li key={m.id} className="lmatch">
                <div className="lmatch__top"><span className={`res res--${m.winnerId === p.id ? 'w' : 'l'}`}>{m.winnerId === p.id ? 'Win' : 'Loss'}</span><span>vs {name(opp)}</span><span className="muted">{DAY.format(new Date(matchTime(m)))}</span></div>
              </li>
            )
          })}
        </ul>
      </div>
    </section>
  )
}
