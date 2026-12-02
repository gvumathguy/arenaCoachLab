import { CardArrow } from '../../components/CardArrow'
import { Link } from 'react-router'
import { ManaPips } from '../../components/ManaPips'
import { deckAccent } from '../../core/mana'
import { useDecks, useMatches, useServices } from '../../core/services/appServices'
import { useMemo } from 'react'
import { formatProfile } from '../../core/analysis/formatProfile'
import { isTrophy, runsAmong } from '../../core/limited/runs'
import { isDefaultFilter } from '../../core/analysis/filters'
import { FilterBar, FilterEmpty } from '../analysis/FilterBar'
import { FILTER_SCOPES, useFiltered, usePageFilter } from '../analysis/useFilter'
import { gameFormat } from '../../core/stats'
import { FormatHeader, FormatProfileView } from '../formatProfile/FormatProfile'
import '../formats.css'
import { RankStrip } from '../ranks/RankStrip'
import { RankHistory } from '../ranks/RankHistory'

const DAY = new Intl.DateTimeFormat(undefined, { month: 'short', day: 'numeric' })

const MENUS = ['set'] as const

export function LimitedPage() {
  const { decks } = useServices()
  const matches = useMatches() // first: re-renders after a Sync, before the runs are read
  const everyRun = decks.listRuns()
  const all = useDecks()
  // `all` stands for the decks `getDeck` reads.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const played = useMemo(() => matches.filter((m) => gameFormat(m, (id) => decks.getDeck(id)) === 'Limited'), [matches, all])
  const sets = useMemo(() => [...new Set(everyRun.map((r) => r.setName))], [everyRun])
  const extra = useMemo(() => ({ runs: everyRun }), [everyRun])
  // The live app's Limited filters, less its event type and deck: set, period and match type.
  const { filter, set, reset } = usePageFilter(FILTER_SCOPES.limited, { sets })
  const { games, options } = useFiltered(played, filter, all, MENUS, extra)
  const hidden = played.length > 0 && games.length === 0
  const narrowed = !isDefaultFilter(filter, FILTER_SCOPES.limited.keys)
  // Under a filter the runs are regrouped from the games left, as the live app does: a run the period
  // cuts counts only its games in the period, in the list and in every total.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const runs = useMemo(() => [...runsAmong(everyRun, played, games, (id) => decks.getDeck(id))].sort((a, b) => b.startedAt.localeCompare(a.startedAt)), [everyRun, played, games])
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
      <FilterBar filter={filter} set={set} reset={reset} show={FILTER_SCOPES.limited.keys} options={options} count={games.length} />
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
{narrowed && <p className="muted rank-unfiltered">Your Arena rank each season; the filters don’t change it.</p>}
        <RankHistory ladders={['Limited']} table />
      </div>
    </section>
  )
}
