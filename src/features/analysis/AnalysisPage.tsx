import { Link, useLocation, useParams } from 'react-router'
import { applyFilter } from '../../core/analysis/filters'
import { useMatches, useServices } from '../../core/services/appServices'
import { FilterBar } from './FilterBar'
import { Cards } from './tabs/Cards'
import { Games } from './tabs/Games'
import { Hands } from './tabs/Hands'
import { Matchups } from './tabs/Matchups'
import { Overview } from './tabs/Overview'
import { Sideboard } from './tabs/Sideboard'
import { Empty } from './parts'
import { useFilter } from './useFilter'
import '../../components/chip.css'
import './analysis.css'

const TABS = [
  { id: 'overview', label: 'Overview' }, { id: 'matchups', label: 'Matchups' }, { id: 'hands', label: 'Mana & hands' },
  { id: 'cards', label: 'Cards' }, { id: 'games', label: 'Games' }, { id: 'sideboard', label: 'Sideboard' },
] as const

export function AnalysisPage() {
  const { tab: raw } = useParams()
  const tab = TABS.find((t) => t.id === raw)?.id ?? 'overview'
  const { search } = useLocation()
  const { decks } = useServices()
  const all = decks.listDecks()
  const matches = useMatches()
  const [filter, setFilter] = useFilter()
  const games = applyFilter(matches, filter, all)

  return (
    <section className="container analysis">
      <header className="analysis__head">
        <p className="eyebrow">Analysis</p>
        <h1>{games.length} games</h1>
      </header>
      <FilterBar filter={filter} set={setFilter} decks={all} />
      <div className="a-tabs" role="tablist" aria-label="Analysis">
        {TABS.map((t) => (
          <Link key={t.id} role="tab" aria-selected={t.id === tab} className={`a-tab ${t.id === tab ? 'is-on' : ''}`} to={`/app/analysis/${t.id}${search}`} replace>
            {t.label}
          </Link>
        ))}
      </div>
      <div className="analysis__body" role="tabpanel" aria-label={TABS.find((t) => t.id === tab)!.label}>
        {games.length === 0 ? <Empty /> : (
          tab === 'overview' ? <Overview games={games} decks={all} />
            : tab === 'matchups' ? <Matchups games={games} />
              : tab === 'hands' ? <Hands games={games} />
                : tab === 'cards' ? <Cards games={games} />
                  : tab === 'games' ? <Games games={games} decks={all} />
                    : <Sideboard games={games} />
        )}
      </div>
    </section>
  )
}
