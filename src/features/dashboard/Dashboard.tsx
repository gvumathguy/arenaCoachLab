import { Bars } from '../../components/charts/Bars'
import { Lines } from '../../components/charts/Lines'
import { nextSteps } from '../../core/analysis/advice'
import { monthly, rolling } from '../../core/analysis/trends'
import { useDataSource, useDecks, useMatches } from '../../core/services/appServices'
import { PlayAGameFirst } from '../sync/FirstGames'
import { FirstSyncSuccess } from '../sync/FirstSyncChecklist'
import { DetailedLogsNotice } from '../sync/DetailedLogs'
import { DeckGrid } from './DeckGrid'
import { PageHeader } from '../../components/PageHeader'
import { formatProfile } from '../../core/analysis/formatProfile'
import { ColorBand } from '../formatProfile/FormatProfile'
import { BrandField } from '../../components/HeaderArt'
import { DeckHealth } from './DeckHealth'
import { KpiGrid } from './KpiGrid'
import { FormatStrip } from './FormatStrip'
import { NextSteps } from './NextSteps'
import { StatTiles } from './StatTiles'
import { SyncButton } from '../sync/SyncButton'
import { YourGames } from './YourGames'
import { DataBanner } from '../sync/DataBanner'
import { AdSlot } from '../account/AdSlot'
import { RankHistory } from '../ranks/RankHistory'
import '../../components/sheet.css'
import { SyncProblemNote } from '../sync/ConnectLog'
import { monthSpan, visibleDecks } from '../../core/stats'
import { carryQuery, describeFilter, GROUP_MENU, isDefaultFilter } from '../../core/analysis/filters'
import { FilterBar, FilterEmpty } from '../analysis/FilterBar'
import { FILTER_SCOPES, useFiltered, usePageFilter } from '../analysis/useFilter'
import '../../components/chip.css'
import './dashboard.css'

const MONTH = new Intl.DateTimeFormat('en', { month: 'short', timeZone: 'UTC' })
const pct = (v: number) => `${Math.round(v * 100)}%`

/** The dashboard's filters are fixed menus: nothing to build from the games. */
const NO_MENUS = [] as const

export function Dashboard() {
  const everyGame = useMatches()
  const everyDeck = useDecks()
  const all = visibleDecks(everyDeck)
  // The live app's main Dashboard filters: formats, period, match type and queue. Everything below reads `matches`.
  const { filter, set, reset } = usePageFilter(FILTER_SCOPES.dashboard)
  const { games: matches } = useFiltered(everyGame, filter, everyDeck, NO_MENUS)
  const narrowed = !isDefaultFilter(filter, FILTER_SCOPES.dashboard.keys)
  // Links into a format, a deck or Analysis open it on the same period and match type (always named, so that page can't bring back its own).
  const carry = `?${carryQuery(filter)}`
  // Your decks: under a filter, the decks played in it (as the live app); with none, every deck, unplayed ones too.
  const played = new Set(matches.map((m) => m.deckId))
  const listed = all.filter((d) => d.format !== 'Brawl' && (!narrowed || played.has(d.id)))
  const months = monthly(matches)
  const roll = rolling(matches, 20)
  // Your colors across every game: the dashboard's wash and band.
  const overall = formatProfile(matches, all)
  // The player's own data with no games yet: say how the first ones arrive instead of empty charts.
  const firstGames = useDataSource() === 'player' && everyGame.length === 0
  return (
    <section className="container dash">
      <DataBanner />
      <PageHeader
        title="Dashboard"
        sub={<>{GROUP_MENU.find(([g]) => g === filter.group)?.[1] ?? 'All formats'}{monthSpan(matches) ? <> · {monthSpan(matches)}</> : null}</>}
        backdrop={<BrandField />}
        actions={<SyncButton />}
      >
        {overall.games > 0 && <ColorBand colors={overall.colors} />}
      </PageHeader>
      {/* The first-games panel already says "no games yet". */}
      <SyncProblemNote hide={firstGames ? ['empty'] : []} />
      <DetailedLogsNotice />
      <FirstSyncSuccess />
      {firstGames ? <PlayAGameFirst /> : <>
      <FilterBar filter={filter} set={set} reset={reset} show={FILTER_SCOPES.dashboard.keys} count={matches.length} />
      {everyGame.length > 0 && matches.length === 0 ? <FilterEmpty /> : <>
      <StatTiles matches={matches} scope={describeFilter(filter)} />
      <AdSlot place="dashboard" />
      <KpiGrid games={matches} decks={all} />
      <div className="dash__section">
        <h2 className="dash__h2">By format</h2>
        <FormatStrip games={matches} decks={all} carry={carry} />
      </div>
      <div className="dash__two">
        <NextSteps steps={nextSteps(matches, all)} />
        <DeckHealth games={matches} decks={all} />
      </div>
      <div className="dash__two">
        <div className="panel-card">
          <h2 className="panel-card__h">Monthly win rate</h2>
          <Bars label="Win rate by month" format={pct} max={1} reference={0.5}
            data={months.map((m) => ({ label: MONTH.format(new Date(`${m.month}-01T00:00:00Z`)), value: m.winRate, sub: `${m.games} games` }))} />
        </div>
        <div className="panel-card">
          <h2 className="panel-card__h">Win rate over your last 20 games</h2>
          <Lines label="Rolling win rate over 20 games" xName="Game" domain={[0, 1]} format={pct} height={200}
            series={[{ name: 'Win rate', values: roll.map((r) => r.winRate) }]} />
        </div>
      </div>
      <div className="panel-card rank-history-card">
        <h2 className="panel-card__h">Rank history</h2>
        {narrowed && <p className="muted rank-unfiltered">Your Arena rank each season; the filters don’t change it.</p>}
        <RankHistory ladders={['Constructed', 'Limited']} />
      </div>
      <div className="dash__section">
        <h2 className="dash__h2">Your games</h2>
        <YourGames games={matches} carry={carry} />
      </div>
      <div className="dash__section">
        <h2 className="dash__h2">Your decks</h2>
        <DeckGrid decks={listed} matches={matches} carry={carry} />
      </div>
      </>}
      </>}
    </section>
  )
}
