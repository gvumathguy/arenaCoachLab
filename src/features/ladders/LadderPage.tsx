import { useState } from 'react'
import { PageHeader } from '../../components/PageHeader'
import { RungsArt } from '../../components/HeaderArt'
import { Link, useParams } from 'react-router'
import { ManaPips } from '../../components/ManaPips'
import { useLadders, useServices } from '../../core/services/appServices'
import '../../components/chip.css'
import '../analysis/analysis.css'
import '../formats.css'
import './ladders.css'
import '../../components/sheet.css'
import { LadderAdmin } from './LadderSheets'

const DAY = new Intl.DateTimeFormat(undefined, { month: 'short', day: 'numeric' })

export function LadderPage() {
  const { ladderId = '' } = useParams()
  const ladder = useLadders().find((l) => l.id === ladderId)!
  const { ladders } = useServices()
  const name = (id: string) => ladder.players.find((p) => p.id === id)?.name ?? id
  const standings = [...ladder.players].sort((a, b) => b.rating - a.rating)
  const yours = ladder.matches.filter((m) => ladder.players.some((p) => p.you && (p.id === m.a || p.id === m.b)))
  return (
    <section className="container fmt">
      <Link className="matchp__back" to="/app/ladders"><span aria-hidden="true">←</span> Ladders</Link>
      <PageHeader title={ladder.name} sub={<>{ladder.season}{ladder.ended ? ' · ended' : ''}</>} art={<RungsArt />} />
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
                  <td className="num" data-rating>{p.rating}</td>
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
          {yours.map((m) => <MatchNote key={m.id} label={`${name(m.a)} vs ${name(m.b)}`} won={ladder.players.some((p) => p.you && p.id === m.winner)} when={DAY.format(new Date(m.playedAt))} note={m.note} onSave={(t) => ladders.setNote(ladder.id, m.id, t)} />)}
        </ul>
      </div>
    </section>
  )
}

function MatchNote({ label, won, when, note, onSave }: { label: string; won: boolean; when: string; note?: string; onSave: (t: string) => void }) {
  const [text, setText] = useState(note ?? '')
  return (
    <li className="lmatch">
      <div className="lmatch__top"><span className={`res res--${won ? 'w' : 'l'}`}>{won ? 'Win' : 'Loss'}</span><span>{label}</span><span className="muted">{when}</span></div>
      <form className="lmatch__note" onSubmit={(e) => { e.preventDefault(); onSave(text) }}>
        <label className="visually-hidden" htmlFor={`n-${label}-${when}`}>Note</label>
        <input id={`n-${label}-${when}`} aria-label="Note" value={text} onChange={(e) => setText(e.target.value)} placeholder="Add a note for this match" />
        <button type="submit" className="chip chip--sm">Save note</button>
      </form>
    </li>
  )
}
