import { CardArrow } from '../../components/CardArrow'
import { Link, Navigate, useParams } from 'react-router'
import { ManaPips } from '../../components/ManaPips'
import { formatProfile } from '../../core/analysis/formatProfile'
import { FormatHeader, FormatProfileView } from '../formatProfile/FormatProfile'
import { colorLabel, deckAccent } from '../../core/mana'
import type { Format } from '../../core/models'
import { useDecks, useMatches, useServices } from '../../core/services/appServices'
import { useMemo } from 'react'
import { formatPercent, formatRecord, gameFormat, record } from '../../core/stats'
import '../../components/chip.css'
import '../formats.css'
import { RankStrip } from '../ranks/RankStrip'
import { RankHistory } from '../ranks/RankHistory'
import { isDefaultFilter } from '../../core/analysis/filters'
import { FilterBar, FilterEmpty } from '../analysis/FilterBar'
import { FILTER_SCOPES, useFiltered, usePageFilter } from '../analysis/useFilter'
import { flagClass, HighlightChip } from '../../components/Highlight'
import { MIN, recordFlags, whyLine } from '../../core/analysis/highlight'

/** Other: Alchemy, Pauper, Gladiator and the like share a page, offered only once one was played (as the live app does). */
const FORMATS: Format[] = ['Standard', 'Historic', 'Pioneer', 'Timeless', 'Other']

const MENUS = ['deck'] as const

export function ConstructedPage() {
  const { format: raw } = useParams()
  const { decks } = useServices()
  const matches = useMatches()
  const known = !raw || FORMATS.includes(raw as Format)
  const format = known ? ((raw as Format) ?? 'Standard') : 'Standard'
  // Each game counts in the format it was played in; a deck shows under every format it was played in.
  const all = useDecks()
  const formatOf = (m: (typeof matches)[number]) => gameFormat(m, (id) => decks.getDeck(id))
  // `all` stands for the decks `formatOf` reads: a deck's format can change on a Sync.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const played = useMemo(() => matches.filter((m) => formatOf(m) === format), [matches, all, format])
  const deckIds = useMemo(() => [...new Set(played.map((m) => m.deckId))], [played])
  // The live app's Constructed filters: deck, period, match type and queue (the format is the tabs). One filter for every tab.
  const { filter, set, reset, search } = usePageFilter(FILTER_SCOPES.constructed, { deckIds })
  const { games, options } = useFiltered(played, filter, all, MENUS)
  if (!known) return <Navigate to="/app/constructed" replace />
  const narrowed = !isDefaultFilter(filter, FILTER_SCOPES.constructed.keys)
  const hidden = played.length > 0 && games.length === 0
  const tabs = FORMATS.filter((f) => f !== 'Other' || f === format || matches.some((m) => formatOf(m) === 'Other'))
  const fDecks = all.filter((d) => (filter.deckId === 'all' ? d.format === format || played.some((m) => m.deckId === d.id) : d.id === filter.deckId))
  const p = formatProfile(games, fDecks)
  // Deck cards: the deck rule on the filtered games, one standout and one needs work at most.
  const deckRows = fDecks.map((d) => ({ d, r: record(games.filter((m) => m.deckId === d.id)) }))
  const deckFlags = recordFlags(deckRows, (x) => x.r, MIN.deck)
  return (
    <section className="container fmt">
      <FormatHeader
        title={format}
        profile={p}
        sub={<>Constructed · <span className="num">{p.games}</span> {p.games === 1 ? 'game' : 'games'} with <span className="num">{fDecks.length}</span> {fDecks.length === 1 ? 'deck' : 'decks'}</>}
        nav={
          <nav className="fmt-chips" aria-label="Formats">
            {tabs.map((f) => <Link key={f} to={`/app/constructed/${f}${search()}`} replace className={`fmt-chip ${f === format ? 'is-on' : ''}`} aria-current={f === format ? 'page' : undefined}>{f}</Link>)}
          </nav>
        }
      />
      <RankStrip ladder="Constructed" />
      <FilterBar filter={filter} set={set} reset={reset} show={FILTER_SCOPES.constructed.keys} options={options} count={games.length} />
      {hidden ? <FilterEmpty /> : <>
      <FormatProfileView p={p} name={format} />
      <div className="panel-card">
        <h2 className="panel-card__h">{format} decks</h2>
        <ul className="cards3">
          {deckRows.map((row) => {
            const { d, r } = row
            const a = deckAccent(d.colors)
            const flag = deckFlags.get(row) ?? null
            return (
              <li key={d.id}>
                <Link to={`/app/decks/${d.id}`} className={`fcard card-link ${flagClass(flag)}`} style={{ ['--deck-g' as string]: a.gradient }}><CardArrow />
                  <span className="fcard__top"><span className="fcard__name">{d.name}</span><ManaPips colors={d.colors} size={16} /></span>
                  <span className="fcard__meta">{colorLabel(d.colors)}</span>
                  <HighlightChip flag={flag} why={whyLine(flag, r.wins, r.wins + r.losses, 'matches')} />
                  <span className="fcard__stats"><span className="num">{formatRecord(r)}</span><span className="fcard__big num hl-num">{formatPercent(r.wins + r.losses ? r.wins / (r.wins + r.losses) : null)}</span></span>
                </Link>
              </li>
            )
          })}
        </ul>
      </div>
      </>}
      <div className="panel-card rank-history-card">
        <h2 className="panel-card__h">Constructed rank by season</h2>
{narrowed && <p className="muted rank-unfiltered">Your Arena rank each season; the filters don’t change it.</p>}
        <RankHistory ladders={['Constructed']} table />
      </div>
    </section>
  )
}
