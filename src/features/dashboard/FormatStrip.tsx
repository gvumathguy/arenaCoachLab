import { Link } from 'react-router'
import { CardArrow } from '../../components/CardArrow'
import { formatProfile } from '../../core/analysis/formatProfile'
import { COLORLESS, MANA } from '../../core/mana'
import type { Deck, Format, MatchResult } from '../../core/models'
import { formatPercent, formatRecord, gameFormat } from '../../core/stats'

const ORDER: Format[] = ['Standard', 'Historic', 'Pioneer', 'Timeless', 'Other', 'Limited', 'Brawl']

/** Each format you play, with its record and colors, linking to its page (where its detail lives). */
/** `carry`: a query string (`?period=…`) for the links, so a format opens on the dashboard's period and match type. */
export function FormatStrip({ games, decks, carry = '' }: { games: MatchResult[]; decks: Deck[]; carry?: string }) {
  const rows = ORDER.map((f) => {
    const deckOf = (id: string) => decks.find((d) => d.id === id)
    const gs = games.filter((g) => gameFormat(g, deckOf) === f)
    const fDecks = decks.filter((d) => d.format === f || gs.some((g) => g.deckId === d.id))
    return { f, fDecks, gs, p: formatProfile(gs, fDecks) }
  }).filter((r) => r.gs.length)
  if (!rows.length) return null
  return (
    <ul className="fstrip" aria-label="Your formats">
      {rows.map(({ f, p }) => (
        <li key={f}>
          <Link to={`${f === 'Limited' ? '/app/limited' : f === 'Brawl' ? '/app/brawl' : `/app/constructed/${f}`}${carry}`} className="fstrip__item card-link"><CardArrow />
            <span className="fstrip__name">{f}</span>
            <span className="fstrip__stats"><span className="fstrip__rate num">{formatPercent(p.winRate)}</span><span className="muted num">{formatRecord(p)}</span></span>
            <span className="fstrip__band" aria-hidden="true">
              {p.colors.map((c) => <i key={c.color} style={{ flexGrow: c.share, background: c.color === 'C' ? COLORLESS : MANA[c.color].fill }} />)}
            </span>
          </Link>
        </li>
      ))}
    </ul>
  )
}
