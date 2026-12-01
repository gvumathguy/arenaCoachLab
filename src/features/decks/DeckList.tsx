import type { CardEntry, Deck } from '../../core/models'
import { CardName } from '../../components/CardName'

const GROUPS: { type: CardEntry['type']; label: string }[] = [
  { type: 'creature', label: 'Creatures' },
  { type: 'spell', label: 'Spells' },
  { type: 'other', label: 'Other' },
  { type: 'land', label: 'Lands' },
]

export function DeckList({ deck }: { deck: Deck }) {
  return (
    <div className="decklist">
      {GROUPS.map((g) => {
        const cards = deck.cards.filter((c) => c.type === g.type)
        if (cards.length === 0) return null
        const count = cards.reduce((n, c) => n + c.count, 0)
        return (
          <div key={g.type} className="decklist__group">
            <h3 className="decklist__h">{g.label} <span className="num">{count}</span></h3>
            <ul>
              {cards.map((c) => (
                <li key={c.name}><span className="decklist__n num">{c.count}</span><CardName name={c.name} /></li>
              ))}
            </ul>
          </div>
        )
      })}
      {deck.sideboard && deck.sideboard.length > 0 && (
        <div className="decklist__group">
          <h3 className="decklist__h">Sideboard <span className="num">{deck.sideboard.reduce((n, c) => n + c.count, 0)}</span></h3>
          <ul>
            {deck.sideboard.map((c) => (
              <li key={c.name}><span className="decklist__n num">{c.count}</span><CardName name={c.name} /></li>
            ))}
          </ul>
        </div>
      )}
    </div>
  )
}
