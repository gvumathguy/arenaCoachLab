import { CardArrow } from '../../components/CardArrow'
import { Link } from 'react-router'
import { ManaPips } from '../../components/ManaPips'
import { deckAccent } from '../../core/mana'
import { useMatches, useServices } from '../../core/services/appServices'
import { formatPercent, record, winRate } from '../../core/stats'
import '../formats.css'

export function BrawlPage() {
  const { decks } = useServices()
  const matches = useMatches()
  return (
    <section className="container fmt">
      <header className="fmt__head">
        <p className="eyebrow">Brawl</p>
        <h1>Commanders</h1>
        <p className="fmt__lede">One 100-card deck per commander, Bo1.</p>
      </header>
      <ul className="cards3" aria-label="Commanders">
        {decks.listCommanders().map((c) => {
          const gs = matches.filter((m) => m.deckId === c.deckId)
          const r = record(gs)
          return (
            <li key={c.id}>
              <Link to={`/app/brawl/${c.id}`} className="fcard card-link" style={{ ['--deck-g' as string]: deckAccent(c.colors).gradient }}><CardArrow />
                <span className="fcard__top"><span className="fcard__name">{c.name}</span><ManaPips colors={c.colors} size={16} /></span>
                <span className="fcard__meta">{gs.length} games</span>
                <span className="fcard__stats"><span className="num">{r.wins}–{r.losses}</span><span className="fcard__big num">{formatPercent(winRate(gs))}</span></span>
              </Link>
            </li>
          )
        })}
      </ul>
    </section>
  )
}
