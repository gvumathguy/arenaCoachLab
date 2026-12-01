import type { Format } from '../../core/models'
import type { FormatFilter } from './deckPicker'

/** Format filter for the deck picker: All first, then each format that has decks, with counts. */
export function FormatChips({ counts, value, onChange }: { counts: { format: Format; count: number }[]; value: FormatFilter; onChange: (f: FormatFilter) => void }) {
  const total = counts.reduce((n, c) => n + c.count, 0)
  const chips: { f: FormatFilter; n: number }[] = [{ f: 'All', n: total }, ...counts.map((c) => ({ f: c.format, n: c.count }))]
  return (
    <div className="deck-fmts" role="group" aria-label="Formats">
      {chips.map(({ f, n }) => (
        <button key={f} type="button" className="deck-fmt" aria-pressed={f === value} onClick={() => onChange(f)}>
          {f}
          <span className="deck-fmt__n num">{n}</span>
        </button>
      ))}
    </div>
  )
}
