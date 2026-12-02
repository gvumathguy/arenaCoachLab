import { CardArrow } from '../../components/CardArrow'
import { Link } from 'react-router'
import { ManaPips } from '../../components/ManaPips'
import { deckAccent } from '../../core/mana'
import { useMatches, useServices } from '../../core/services/appServices'
import { formatPercent, formatRecord, matchCount, record, winRate } from '../../core/stats'
import { formatProfile } from '../../core/analysis/formatProfile'
import { FormatHeader, FormatProfileView } from '../formatProfile/FormatProfile'
import '../formats.css'

export function BrawlPage() {
  const { decks } = useServices()
  const matches = useMatches()
  const bDecks = decks.listDecks().filter((d) => d.format === 'Brawl')
  const p = formatProfile(matches.filter((m) => bDecks.some((d) => d.id === m.deckId)), bDecks)
  return (
    <section className="container fmt">
      <FormatHeader title="Brawl" profile={p} sub={<>One 100-card deck per commander · <span className="num">{decks.listCommanders().length}</span> commanders, <span className="num">{p.games}</span> games</>} />
      <FormatProfileView p={p} name="Brawl" />
      <h2 className="fmt__h2">Commanders</h2>
      <ul className="cards3" aria-label="Commanders">
        {decks.listCommanders().map((c) => {
          const gs = matches.filter((m) => m.deckId === c.deckId)
          const r = record(gs)
          return (
            <li key={c.id}>
              <Link to={`/app/brawl/${c.id}`} className="fcard card-link" style={{ ['--deck-g' as string]: deckAccent(c.colors).gradient }}><CardArrow />
                <span className="fcard__top"><span className="fcard__name">{c.name}</span><ManaPips colors={c.colors} size={16} /></span>
                <span className="fcard__meta">{matchCount(r)} {matchCount(r) === 1 ? 'match' : 'matches'}</span>
                <span className="fcard__stats"><span className="num">{formatRecord(r)}</span><span className="fcard__big num">{formatPercent(winRate(gs))}</span></span>
              </Link>
            </li>
          )
        })}
      </ul>
    </section>
  )
}
