import { useState } from 'react'
import { ConnectLog } from '../sync/ConnectLog'
import { NewDeckSheet } from './DeckSheets'

/** Decks with nothing to show: Sync the Arena log (decks come from it). */
export function NoDecks() {
  const [open, setOpen] = useState(false)
  return (
    <section className="container fmt">
      <header className="fmt__head"><p className="eyebrow">Decks</p><h1>No decks yet</h1></header>
      <div className="panel-card">
        <p>Your decks come from Arena: connect your log and press Sync, and every deck you built gets its own tab.</p>
        <ConnectLog />
        <p className="muted">Or start one by hand: <button type="button" className="chip chip--sm" onClick={() => setOpen(true)}>+ New deck</button></p>
      </div>
      <NewDeckSheet open={open} onClose={() => setOpen(false)} />
    </section>
  )
}
