import { ConnectLog } from '../sync/ConnectLog'
import { PageHeader } from '../../components/PageHeader'

/** Decks with nothing to show: decks come only from Arena, so Sync the log. */
export function NoDecks() {
  return (
    <section className="container fmt">
      <PageHeader title="No decks yet" sub="Decks come from Arena" />
      <div className="panel-card">
        <p>Your decks come from Arena: connect your log and press Sync, and every deck you built gets its own tab. Each Sync picks up the changes you make to them in Arena.</p>
        <ConnectLog />
      </div>
    </section>
  )
}
