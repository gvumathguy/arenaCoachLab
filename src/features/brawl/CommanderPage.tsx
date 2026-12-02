import { Link, Navigate, useParams } from 'react-router'
import { CardArrow } from '../../components/CardArrow'
import { PageHeader } from '../../components/PageHeader'
import { colorLabel, deckAccent, deckWash } from '../../core/mana'
import { ManaPips } from '../../components/ManaPips'
import { bestCard } from '../../core/analysis/cards'
import { summary } from '../../core/analysis/summary'
import { gamesOfCommander, variantsPlayed } from '../../core/brawl/commanders'
import type { Deck } from '../../core/models'
import { useMatches, useServices } from '../../core/services/appServices'
import { deckSize, formatPercent, formatRecord, recent, record } from '../../core/stats'
import { RecentMatches } from '../decks/RecentMatches'
import '../formats.css'
import '../decks/decks.css'

export function CommanderPage() {
  const { commanderId = '' } = useParams()
  const { decks } = useServices()
  const matches = useMatches()
  const c = decks.getCommander(commanderId)
  // Gone after a change of data (demo ↔ your own): back to Brawl.
  if (!c) return <Navigate to="/app/brawl" replace />
  const cDecks = (c.deckIds ?? [c.deckId]).map((id) => decks.getDeck(id)).filter((d): d is Deck => !!d)
  const games = gamesOfCommander(c, matches, (id) => decks.getDeck(id))
  const s = summary(games)
  const best = bestCard(games)
  // Its deck's size (60 in Standard Brawl, 100 in Historic), when the list is known.
  const size = cDecks[0] ? deckSize(cDecks[0]) : 0
  const variants = variantsPlayed(games, (id) => decks.getDeck(id))
  // The deck pages are the way to a Brawl deck (they stay out of the Decks picker); a deck deleted in Arena has none.
  const open = cDecks.filter((d) => !d.deletedInArena)
  return (
    <section className="container fmt">
      <Link className="matchp__back" to="/app/brawl"><span aria-hidden="true">←</span> Brawl</Link>
      <PageHeader title={c.name} sub={<><ManaPips colors={c.colors} size={14} /> {[colorLabel(c.colors), size ? `${size} cards` : '', ...variants].filter(Boolean).join(' · ')}</>} wash={deckWash(c.colors)} />
      <div className="panel-card">
        <dl className="profile" style={{ gridTemplateColumns: 'repeat(4, minmax(0, 1fr))' }}>
          <div><dt>Games</dt><dd className="num">{s.games}</dd></div>
          <div><dt>Win rate</dt><dd className="num">{formatPercent(s.gameWinRate)}</dd></div>
          <div><dt>Average game</dt><dd className="num">{s.avgTurns == null ? '—' : `${s.avgTurns.toFixed(1)} turns`}</dd></div>
          <div><dt>Best card</dt><dd>{best?.card ?? '—'}</dd></div>
        </dl>
      </div>
      {open.length > 0 && (
        <div className="panel-card">
          <h2 className="panel-card__h">{open.length === 1 ? 'Deck' : 'Decks'}</h2>
          <ul className="cards3" aria-label="Decks with this commander">
            {open.map((d) => {
              const r = record(games.filter((m) => m.deckId === d.id))
              return (
                <li key={d.id}>
                  <Link to={`/app/decks/${d.id}`} className="fcard card-link" style={{ ['--deck-g' as string]: deckAccent(d.colors).gradient }}><CardArrow />
                    <span className="fcard__top"><span className="fcard__name">{d.name}</span><ManaPips colors={d.colors} size={16} /></span>
                    <span className="fcard__meta">List, export and suggestions</span>
                    <span className="fcard__stats"><span className="num">{formatRecord(r)}</span></span>
                  </Link>
                </li>
              )
            })}
          </ul>
        </div>
      )}
      <div className="panel-card">
        <h2 className="panel-card__h">Recent games</h2>
        <RecentMatches matches={recent(games, 12)} />
      </div>
    </section>
  )
}
