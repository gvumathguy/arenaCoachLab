import { Bars } from '../../components/charts/Bars'
import { Lines } from '../../components/charts/Lines'
import { nextSteps } from '../../core/analysis/advice'
import { monthly, rolling } from '../../core/analysis/trends'
import { useDataSource, useDecks, useMatches, useServices } from '../../core/services/appServices'
import { PlayAGameFirst } from '../sync/FirstGames'
import { DetailedLogsNotice } from '../sync/DetailedLogs'
import { DeckGrid } from './DeckGrid'
import { PageHeader } from '../../components/PageHeader'
import { formatProfile } from '../../core/analysis/formatProfile'
import { ColorBand } from '../formatProfile/FormatProfile'
import { GameField } from '../../components/HeaderArt'
import { deckAccent } from '../../core/mana'
import { DeckHealth } from './DeckHealth'
import { KpiGrid } from './KpiGrid'
import { FormatStrip } from './FormatStrip'
import { NextSteps } from './NextSteps'
import { StatTiles } from './StatTiles'
import { SyncButton } from './SyncButton'
import { YourGames } from './YourGames'
import { DataBanner } from '../sync/DataBanner'
import { AdSlot } from '../account/AdSlot'
import { RankHistory } from '../ranks/RankHistory'
import { ReadyToPlay } from '../social/ReadyToPlay'
import '../../components/sheet.css'
import { SyncProblemNote } from '../sync/ConnectLog'
import { monthSpan, visibleDecks } from '../../core/stats'
import '../../components/chip.css'
import './dashboard.css'

const MONTH = new Intl.DateTimeFormat('en', { month: 'short', timeZone: 'UTC' })
const pct = (v: number) => `${Math.round(v * 100)}%`

export function Dashboard() {
  const { decks } = useServices()
  const matches = useMatches()
  useDecks()
  const all = visibleDecks(decks.listDecks())
  const months = monthly(matches)
  const roll = rolling(matches, 20)
  // Your colors across every game: the dashboard's wash and band.
  const overall = formatProfile(matches, all)
  // Every game as a tile in its deck's color: the dashboard's signature.
  const colorOf = new Map(all.map((d) => [d.id, deckAccent(d.colors).solid]))
  const field = [...matches].sort((a, b) => a.playedAt.localeCompare(b.playedAt)).map((m) => ({ won: m.won, color: colorOf.get(m.deckId) ?? '#9aa1aa' }))
  // The player's own data with no games yet: say how the first ones arrive instead of empty charts.
  const firstGames = useDataSource() === 'player' && matches.length === 0
  return (
    <section className="container dash">
      <DataBanner />
      <PageHeader
        title="Dashboard"
        sub={<>All formats{monthSpan(matches) ? <> · {monthSpan(matches)}</> : null}</>}
        backdrop={field.length ? <GameField games={field} /> : undefined}
        actions={<><ReadyToPlay /><SyncButton /></>}
      >
        {overall.games > 0 && <ColorBand colors={overall.colors} />}
      </PageHeader>
      {/* The first-games panel already says "no games yet". */}
      <SyncProblemNote hide={firstGames ? ['empty'] : []} />
      <DetailedLogsNotice />
      {firstGames ? <PlayAGameFirst /> : <>
      <StatTiles matches={matches} />
      <AdSlot place="dashboard" />
      <KpiGrid games={matches} decks={all} />
      <div className="dash__section">
        <h2 className="dash__h2">By format</h2>
        <FormatStrip games={matches} decks={all} />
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
        <RankHistory ladders={['Constructed', 'Limited']} />
      </div>
      <div className="dash__section">
        <h2 className="dash__h2">Your games</h2>
        <YourGames games={matches} />
      </div>
      <div className="dash__section">
        <h2 className="dash__h2">Your decks</h2>
        <DeckGrid decks={all.filter((d) => d.format !== 'Brawl')} matches={matches} />
      </div>
      </>}
    </section>
  )
}
