import { useState } from 'react'
import { Sheet } from '../../components/Sheet'
import { CardName } from '../../components/CardName'
import { arenaDeckText, deckFileName } from '../../core/deckText'
import { copyText, downloadText } from '../../core/download'
import type { Deck } from '../../core/models'
import '../../components/chip.css'

/** Export: Arena's import format, to copy or download. */
export function ExportDeckSheet({ deck, open, onClose }: { deck: Deck; open: boolean; onClose: () => void }) {
  // The commander Arena logged; else (demo decks, older saves) the first single creature.
  const commander = deck.cards.find((c) => c.commander)?.name ?? (deck.format === 'Brawl' ? deck.cards.find((c) => c.type === 'creature' && c.count === 1)?.name : undefined)
  const text = arenaDeckText(deck, commander)
  const [copied, setCopied] = useState<'yes' | 'no' | null>(null)
  return (
    <Sheet open={open} title={`Export ${deck.name}`} onClose={onClose} wide>
      <p className="muted" style={{ margin: 0 }}>In Arena’s import format: copy it, then in Arena open Decks › Import.</p>
      <pre className="export-text" tabIndex={0} aria-label="Deck list in Arena format">{text}</pre>
      <div className="sheet__actions">
        <span className="grow muted" role="status">{copied === 'yes' ? 'Copied.' : copied === 'no' ? 'Your browser blocked copying; select the text instead.' : ''}</span>
        <button type="button" className="chip chip--sm" onClick={() => downloadText(deckFileName(deck.name), text)}>Download .txt</button>
        <button type="button" className="chip chip--sm connect__primary" onClick={async () => setCopied((await copyText(text)) ? 'yes' : 'no')}>Copy for Arena</button>
      </div>
    </Sheet>
  )
}

/** What changed in the list between Syncs, newest first. */
export function DeckChanges({ deck }: { deck: Deck }) {
  if (!deck.history?.length) return null
  const fmt = new Intl.DateTimeFormat(undefined, { dateStyle: 'medium' })
  return (
    <div className="panel-card">
      <h2 className="panel-card__h">Recent changes</h2>
      <ul className="deck-changes">
        {deck.history.slice(0, 5).map((h, i) => (
          <li key={`${h.at}-${i}`}>
            <span className="muted">{fmt.format(new Date(h.at))}</span>
            <span>
              {h.added.map((c) => <span key={`+${c.name}`} className="deck-changes__add">+{c.count} <CardName name={c.name} /> </span>)}
              {h.removed.map((c) => <span key={`-${c.name}`} className="deck-changes__cut">−{c.count} <CardName name={c.name} /> </span>)}
            </span>
          </li>
        ))}
      </ul>
    </div>
  )
}
