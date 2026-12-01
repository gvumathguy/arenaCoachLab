import { CardArrow } from '../../components/CardArrow'
import { Link } from 'react-router'
import { ManaPips } from '../../components/ManaPips'
import { deckAccent } from '../../core/mana'
import { useServices } from '../../core/services/appServices'
import '../formats.css'
import { RankStrip } from '../ranks/RankStrip'
import { RankHistory } from '../ranks/RankHistory'

const DAY = new Intl.DateTimeFormat(undefined, { month: 'short', day: 'numeric' })

export function LimitedPage() {
  const { decks } = useServices()
  const runs = [...decks.listRuns()].sort((a, b) => b.startedAt.localeCompare(a.startedAt))
  const done = runs.filter((r) => !r.active)
  const avgWins = done.length ? done.reduce((n, r) => n + r.wins, 0) / done.length : null
  return (
    <section className="container fmt">
      <header className="fmt__head">
        <p className="eyebrow">Limited</p>
        <h1>{runs.length} runs</h1>
        <p className="fmt__lede">Drafts and sealed events, each with its picks, its deck and its games.</p>
      </header>
      <RankStrip ladder="Limited" />
      <div className="panel-card">
        <dl className="profile" style={{ gridTemplateColumns: 'repeat(4, minmax(0, 1fr))' }}>
          <div><dt>Finished runs</dt><dd className="num">{done.length}</dd></div>
          <div><dt>Average wins</dt><dd className="num">{avgWins == null ? '—' : avgWins.toFixed(1)}</dd></div>
          <div><dt>7-win runs</dt><dd className="num">{done.filter((r) => r.wins === 7).length}</dd></div>
          <div><dt>Gems won</dt><dd className="num">{runs.reduce((n, r) => n + r.gems, 0).toLocaleString('en')}</dd></div>
        </dl>
      </div>
      <ul className="cards3" aria-label="Runs">
        {runs.map((r) => {
          const deck = decks.getDeck(r.deckId)!
          return (
            <li key={r.id}>
              <Link to={`/app/limited/${r.id}`} className="fcard card-link" style={{ ['--deck-g' as string]: deckAccent(deck.colors).gradient }}><CardArrow />
                <span className="fcard__top">
                  <span className="fcard__name">{r.setName}</span>
                  {r.active ? <span className="badge badge--live">In progress</span> : r.wins === 7 ? <span className="badge badge--trophy">7 wins</span> : null}
                </span>
                <span className="fcard__meta">{r.kind} · started {DAY.format(new Date(r.startedAt))}</span>
                <span className="fcard__stats">
                  <ManaPips colors={deck.colors} size={14} />
                  <span className="fcard__big num">{r.wins}–{r.losses}</span>
                </span>
                <span className="fcard__meta num">{r.active ? 'Prize when finished' : `${r.gems.toLocaleString('en')} gems`}</span>
              </Link>
            </li>
          )
        })}
      </ul>
      <div className="panel-card rank-history-card">
        <h2 className="panel-card__h">Limited rank by season</h2>
        <RankHistory ladders={['Limited']} table />
      </div>
    </section>
  )
}
