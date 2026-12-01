import { useMatches, useServices } from '../../core/services/appServices'
import { DeckGrid } from './DeckGrid'
import { StatTiles } from './StatTiles'
import { SyncButton } from './SyncButton'
import './dashboard.css'

export function Dashboard() {
  const { decks } = useServices()
  const matches = useMatches()
  return (
    <section className="container dash">
      <header className="dash__head">
        <div>
          <p className="eyebrow">November · all formats</p>
          <h1>Dashboard</h1>
        </div>
        <SyncButton />
      </header>
      <StatTiles matches={matches} />
      <div className="dash__section">
        <h2 className="dash__h2">Your decks</h2>
        <DeckGrid decks={decks.listDecks()} matches={matches} />
      </div>
    </section>
  )
}
