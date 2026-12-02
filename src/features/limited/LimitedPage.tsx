import { CardArrow } from '../../components/CardArrow'
import { Link } from 'react-router'
import { ManaPips } from '../../components/ManaPips'
import { deckAccent } from '../../core/mana'
import { useMatches, useServices } from '../../core/services/appServices'
import { formatProfile } from '../../core/analysis/formatProfile'
import { gamesOfRun, isTrophy } from '../../core/limited/runs'
import { applyFilter, filterOptions, isDefaultFilter } from '../../core/analysis/filters'
import { FilterBar, FilterEmpty } from '../analysis/FilterBar'
import { FILTER_SCOPES, usePageFilter } from '../analysis/useFilter'
import { gameFormat } from '../../core/stats'
import { FormatHeader, FormatProfileView } from '../formatProfile/FormatProfile'
import '../formats.css'
import { RankStrip } from '../ranks/RankStrip'
import { RankHistory } from '../ranks/RankHistory'

const DAY = new Intl.DateTimeFormat(undefined, { month: 'short', day: 'numeric' })

export function LimitedPage() {
  const { decks } = useServices()
  const matches = useMatches() // first: re-renders after a Sync, before the runs are read
  const everyRun = [...decks.listRuns()].sort((a, b) => b.startedAt.localeCompare(a.startedAt))
  const all = decks.listDecks()
  const played = matches.filter((m) => gameFormat(m, (id) => decks.getDeck(id)) === 'Limited')
  // The live app's Limited filters, less its event type and deck: set, period and match type.
  const { filter, set, reset } = usePageFilter(FILTER_SCOPES.limited)
  const ctx = { runs: everyRun }
  const games = applyFilter(played, filter, all, ctx)
  const hidden = played.length > 0 && games.length === 0
  // A run is shown whole (its record is the event's) when any of its games passes the filter.
  const runs = isDefaultFilter(filter, FILTER_SCOPES.limited.keys) ? everyRun : everyRun.filter((r) => gamesOfRun(r, games).length > 0)
  const done = runs.filter((r) => !r.active)
  const avgWins = done.length ? done.reduce((n, r) => n + r.wins, 0) / done.length : null
  // The prize is known only where the data has it (demo runs): Arena's log doesn't say.
  const prizes = runs.some((r) => r.gems != null)
  const lDecks = all.filter((d) => d.format === 'Limited' || played.some((m) => m.deckId === d.id))
  const p = formatProfile(games, lDecks)
  return (
    <section className="container fmt">
      <FormatHeader title="Limited" profile={p} sub={<>Drafts and sealed · <span className="num">{runs.length}</span> {runs.length === 1 ? 'run' : 'runs'}, <span className="num">{p.games}</span> games</>} />
      <RankStrip ladder="Limited" />
      <FilterBar filter={filter} set={set} reset={reset} show={FILTER_SCOPES.limited.keys} options={filterOptions(played, filter, all, ctx)} />
      {hidden ? <FilterEmpty /> : <>
      <div className="panel-card">
        <dl className="profile" style={{ gridTemplateColumns: `repeat(${prizes ? 4 : 3}, minmax(0, 1fr))` }}>
          <div><dt>Finished runs</dt><dd className="num">{done.length}</dd></div>
          <div><dt>Average wins</dt><dd className="num">{avgWins == null ? '—' : avgWins.toFixed(1)}</dd></div>
          <div><dt>Trophies</dt><dd className="num">{runs.filter(isTrophy).length}</dd></div>
          {prizes && <div><dt>Gems won</dt><dd className="num">{runs.reduce((n, r) => n + (r.gems ?? 0), 0).toLocaleString('en')}</dd></div>}
        </dl>
      </div>
      <FormatProfileView p={p} name="Limited" />
      <ul className="cards3" aria-label="Runs">
        {runs.map((r) => {
          const colors = decks.getDeck(r.deckId)?.colors ?? []
          return (
            <li key={r.id}>
              <Link to={`/app/limited/${r.id}`} className="fcard card-link" style={{ ['--deck-g' as string]: deckAccent(colors).gradient }}><CardArrow />
                <span className="fcard__top">
                  <span className="fcard__name">{r.setName}</span>
                  {r.active ? <span className="badge badge--live">In progress</span> : isTrophy(r) ? <span className="badge badge--trophy">Trophy</span> : null}
                </span>
                <span className="fcard__meta">{r.kind} · started {DAY.format(new Date(r.startedAt))}</span>
                <span className="fcard__stats">
                  <ManaPips colors={colors} size={14} />
                  <span className="fcard__big num">{r.wins}–{r.losses}</span>
                </span>
                <span className="fcard__meta num">{r.active ? (prizes ? 'Prize when finished' : 'Still going') : r.gems != null ? `${r.gems.toLocaleString('en')} gems` : r.status === 'dropped' ? 'Ended early' : 'Finished'}</span>
              </Link>
            </li>
          )
        })}
      </ul>
      </>}
      <div className="panel-card rank-history-card">
        <h2 className="panel-card__h">Limited rank by season</h2>
        <RankHistory ladders={['Limited']} table />
      </div>
    </section>
  )
}
