import { ConnectLog } from '../sync/ConnectLog'

/** Decks with nothing to show: Sync the Arena log (decks come from it). */
export function NoDecks() {
  return (
    <section className="container fmt">
      <header className="fmt__head"><p className="eyebrow">Decks</p><h1>No decks yet</h1></header>
      <div className="panel-card">
        <p>Your decks come from Arena: connect your log and press Sync, and every deck you built gets its own tab.</p>
        <ConnectLog />
      </div>
    </section>
  )
}
