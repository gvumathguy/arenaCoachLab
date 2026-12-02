import { useState } from 'react'
import { deckHealth } from '../../core/analysis/advice'
import type { Deck, MatchResult } from '../../core/models'
import { ManaPips } from '../../components/ManaPips'

/** Strengths and weak spots of one deck, chosen from the most-played four. */
export function DeckHealth({ games, decks }: { games: MatchResult[]; decks: Deck[] }) {
  const top = decks
    .map((d) => ({ d, n: games.filter((g) => g.deckId === d.id).length }))
    .sort((a, b) => b.n - a.n).slice(0, 4).map((x) => x.d)
  const [picked, setId] = useState(top[0]?.id)
  // A filter can drop the picked deck from the top four: then the most played one.
  const id = top.some((d) => d.id === picked) ? picked : top[0]?.id
  const h = deckHealth(games.filter((g) => g.deckId === id))
  return (
    <div className="panel-card">
      <h2 className="panel-card__h">Deck health</h2>
      <div className="health__pick" role="group" aria-label="Deck health deck">
        {top.map((d) => (
          <button key={d.id} type="button" className={`chip chip--sm ${d.id === id ? 'is-on' : ''}`} aria-pressed={d.id === id} onClick={() => setId(d.id)}>
            <ManaPips colors={d.colors} size={14} />{d.name}
          </button>
        ))}
      </div>
      <div className="health">
        <div className="health__col health__col--good">
          <p className="health__h">Doing well</p>
          <ul>{h.good.length ? h.good.map((x) => <li key={x}>{x}</li>) : <li className="muted">Nothing stands out yet.</li>}</ul>
        </div>
        <div className="health__col health__col--watch">
          <p className="health__h">Watch out for</p>
          <ul>{h.watch.length ? h.watch.map((x) => <li key={x}>{x}</li>) : <li className="muted">No weak spots in these games.</li>}</ul>
        </div>
      </div>
    </div>
  )
}
