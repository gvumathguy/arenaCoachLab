import { Link, useLocation, useParams } from 'react-router'
import { useDecks, useMatches } from '../../core/services/appServices'
import { FilterBar } from './FilterBar'
import { PageHeader } from '../../components/PageHeader'
import { PlotArt } from '../../components/HeaderArt'
import { rolling } from '../../core/analysis/trends'
import { Cards } from './tabs/Cards'
import { Games } from './tabs/Games'
import { Hands } from './tabs/Hands'
import { Matchups } from './tabs/Matchups'
import { Overview } from './tabs/Overview'
import { Sideboard } from './tabs/Sideboard'
import { Empty } from './parts'
import { FILTER_SCOPES, useFilter, useFiltered } from './useFilter'
import '../../components/chip.css'
import './analysis.css'

const TABS = [
  { id: 'overview', label: 'Overview' }, { id: 'matchups', label: 'Matchups' }, { id: 'hands', label: 'Mana & hands' },
  { id: 'cards', label: 'Cards' }, { id: 'games', label: 'Games' }, { id: 'sideboard', label: 'Sideboard' },
] as const

const MENUS = ['deck'] as const

export function AnalysisPage() {
  const { tab: raw } = useParams()
  const tab = TABS.find((t) => t.id === raw)?.id ?? 'overview'
  const { search } = useLocation()
  const all = useDecks()
  const matches = useMatches()
  const [filter, setFilter, resetFilter] = useFilter()
  const { games, options } = useFiltered(matches, filter, all, MENUS)

  return (
    <section className="container analysis">
      <PageHeader
        title={`${games.length} games`}
        sub="Analysis · filter by period, deck and format"
        art={<PlotArt values={rolling(games, 20).map((r) => r.winRate)} />}
      />
      <FilterBar filter={filter} set={setFilter} reset={resetFilter} show={FILTER_SCOPES.analysis.keys} options={options} count={games.length} />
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
