import type { GameFilter } from '../../core/analysis/filters'
import type { Deck } from '../../core/models'

const FORMATS = ['all', 'Standard', 'Historic', 'Explorer', 'Limited', 'Brawl'] as const

export function FilterBar({ filter, set, decks }: { filter: GameFilter; set: (p: Partial<GameFilter>) => void; decks: Deck[] }) {
  return (
    <div className="fbar" role="group" aria-label="Filters">
      <div className="seg" role="group" aria-label="Match type">
        {(['all', 'Bo1', 'Bo3'] as const).map((b) => (
          <button key={b} type="button" className={filter.bo === b ? 'is-on' : ''} aria-pressed={filter.bo === b} onClick={() => set({ bo: b })}>
            {b === 'all' ? 'All' : b}
          </button>
        ))}
      </div>
      <label className="sel">
        <span>Period</span>
        <select value={filter.period} onChange={(e) => set({ period: e.target.value as GameFilter['period'] })}>
          <option value="all">All time</option><option value="90d">Last 90 days</option><option value="30d">Last 30 days</option><option value="7d">Last 7 days</option>
        </select>
      </label>
      <label className="sel">
        <span>Deck</span>
        <select value={filter.deckId} onChange={(e) => set({ deckId: e.target.value })}>
          <option value="all">All decks</option>
          {decks.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
        </select>
      </label>
      <label className="sel">
        <span>Format</span>
        <select value={filter.format} onChange={(e) => set({ format: e.target.value as GameFilter['format'] })}>
          {FORMATS.map((f) => <option key={f} value={f}>{f === 'all' ? 'All formats' : f}</option>)}
        </select>
      </label>
    </div>
  )
}
