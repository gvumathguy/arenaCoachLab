import { Link, useLocation, useParams } from 'react-router'
import { applyFilter, filterOptions } from '../../core/analysis/filters'
import { useMatches, usePro, useServices } from '../../core/services/appServices'
import { FREE } from '../../core/billing/tiers'
import { ProLock, ProTag } from '../account/ProLock'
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
import { FILTER_SCOPES, useFilter } from './useFilter'
import '../../components/chip.css'
import './analysis.css'

/** What a locked tab would show, for its Pro lock. */
const PRO_WHY: Record<string, string> = {
  matchups: 'Your win rate against each color pair and archetype, and where you lose most.',
  hands: 'How your keeps, mulligans and land counts turn into wins.',
  cards: 'Which cards win when you draw them, and which sit dead.',
  sideboard: 'What your sideboarding changes in games 2 and 3.',
}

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
  const [filter, setFilter, resetFilter] = useFilter()
  const games = applyFilter(matches, filter, all)
  const pro = usePro()
  const locked = (id: string) => !pro && !FREE.analysisTabs.includes(id)

  return (
    <section className="container analysis">
      <PageHeader
        title={`${games.length} games`}
        sub="Analysis · filter by period, deck and format"
        art={<PlotArt values={rolling(games, 20).map((r) => r.winRate)} />}
      />
      <FilterBar filter={filter} set={setFilter} reset={resetFilter} show={FILTER_SCOPES.analysis.keys} options={filterOptions(matches, filter, all)} />
      <div className="a-tabs" role="tablist" aria-label="Analysis">
        {TABS.map((t) => (
          <Link key={t.id} role="tab" aria-selected={t.id === tab} className={`a-tab ${t.id === tab ? 'is-on' : ''}`} to={`/app/analysis/${t.id}${search}`} replace>
            {t.label}{locked(t.id) && <ProTag />}
          </Link>
        ))}
      </div>
      <div className="analysis__body" role="tabpanel" aria-label={TABS.find((t) => t.id === tab)!.label}>
        {locked(tab) ? <ProLock title={`${TABS.find((t) => t.id === tab)!.label} is part of Pro`}>{PRO_WHY[tab]}</ProLock> : games.length === 0 ? <Empty /> : (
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
