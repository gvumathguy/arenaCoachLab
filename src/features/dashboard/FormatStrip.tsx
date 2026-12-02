import { Link } from 'react-router'
import { CardArrow } from '../../components/CardArrow'
import { formatProfile } from '../../core/analysis/formatProfile'
import { COLORLESS, MANA } from '../../core/mana'
import type { Deck, Format, MatchResult } from '../../core/models'
import { formatPercent, formatRecord, gameFormat } from '../../core/stats'
import { formatRoute } from '../sync/MatchEndNotice'

const ORDER: Format[] = ['Standard', 'Historic', 'Pioneer', 'Limited', 'Brawl']

/** Each format you play, with its record and colors, linking to its page (where its detail lives). */
export function FormatStrip({ games, decks }: { games: MatchResult[]; decks: Deck[] }) {
  const rows = ORDER.map((f) => {
    const deckOf = (id: string) => decks.find((d) => d.id === id)
    const gs = games.filter((g) => gameFormat(g, deckOf) === f)
    const fDecks = decks.filter((d) => d.format === f || gs.some((g) => g.deckId === d.id))
    return { f, fDecks, gs, p: formatProfile(gs, fDecks) }
  }).filter((r) => r.gs.length)
  if (!rows.length) return null
  return (
    <ul className="fstrip" aria-label="Your formats">
      {rows.map(({ f, fDecks, p }) => (
        <li key={f}>
          <Link to={formatRoute(fDecks[0])} className="fstrip__item card-link"><CardArrow />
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
