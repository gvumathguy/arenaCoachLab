import { useId, useState } from 'react'
import {
  activeFilters, BO_MENU, defaultCustomRange, dayKey, FILTER_FORMATS, GROUP_MENU, PERIOD_MENU, QUEUE_MENU,
  type FilterKey, type FilterOption, type FilterOptions, type GameFilter, type Period,
} from '../../core/analysis/filters'
import { nowMs } from '../../core/clock'
import type { BrawlVariant } from '../../core/models'
import '../../components/button.css'
import './analysis.css'

/** "Ember Rush (12)"; a set counts runs: "DSK (2 runs)". */
const counted = (o: FilterOption, unit?: string) => `${o.label} (${o.count}${unit ? ` ${unit}${o.count === 1 ? '' : 's'}` : ''})`

/** A menu's choices, with the picked one kept even when the other filters leave it no games. */
function Options({ options, value, unit }: { options: FilterOption[]; value: string; unit?: string }) {
  const missing = value !== 'all' && !options.some((o) => o.value === value)
  return (
    <>
      {options.map((o) => <option key={o.value} value={o.value}>{counted(o, unit)}</option>)}
      {missing && <option value={value}>{value}</option>}
    </>
  )
}

/**
 * The one filter bar, on every filtered page: the live app's filters in its order and words
 * (dashboard_filter_bar.dart). `show` picks the page's filters; `options` fills the Deck,
 * Variant, Set and Commander menus (only choices with games, with counts). On phones it folds
 * behind a "Filters (n)" button, n being the filters that are set.
 *
 * `clears`: every filter Clear filters resets (the page's whole scope), when some of them are shown
 * outside the bar (Brawl's variant chips). `count`: the games left, announced after a change.
 */
export function FilterBar({ filter, set, reset, show, options, clears = show, count }: {
  filter: GameFilter
  set: (p: Partial<GameFilter>) => void
  reset: () => void
  show: readonly FilterKey[]
  options?: Partial<FilterOptions>
  clears?: readonly FilterKey[]
  count?: number
}) {
  const has = (k: FilterKey) => show.includes(k)
  const active = activeFilters(filter, clears)
  const [open, setOpen] = useState(false)
  const body = useId()
  const today = dayKey(nowMs())
  const choosePeriod = (p: Period) => set(p === 'custom' ? { period: p, ...defaultCustomRange(nowMs()) } : { period: p, from: '', to: '' })
  return (
    <div className={`fbar-wrap ${open ? 'is-open' : ''}`} role="group" aria-label="Filters">
      <button type="button" className="btn btn--ghost fbar__toggle" aria-expanded={open} aria-controls={body} onClick={() => setOpen(!open)}>
        Filters{active > 0 && ` (${active})`}
      </button>
      {count !== undefined && <p className="visually-hidden" aria-live="polite" data-testid="filter-count">{count} {count === 1 ? 'game matches' : 'games match'}</p>}
    <div className="fbar fbar--filters" id={body}>
      {has('variant') && (
        <label className="sel">
          <span>Variant</span>
          <select value={filter.variant} onChange={(e) => set({ variant: e.target.value as BrawlVariant | 'all' })}>
            <option value="all">All</option>
            <Options options={options?.variants ?? []} value={filter.variant} />
          </select>
        </label>
      )}
      {has('set') && (
        <label className="sel">
          <span>Set</span>
          <select value={filter.set} onChange={(e) => set({ set: e.target.value })}>
            <option value="all">All sets</option>
            <Options options={options?.sets ?? []} value={filter.set} unit="run" />
          </select>
        </label>
      )}
      {has('commander') && (
        <label className="sel">
          <span>Commander</span>
          <select value={filter.commander} onChange={(e) => set({ commander: e.target.value })}>
            <option value="all">All commanders</option>
            <Options options={options?.commanders ?? []} value={filter.commander} />
          </select>
        </label>
      )}
      {has('group') && (
        <label className="sel">
          <span>Formats</span>
          <select value={filter.group} onChange={(e) => set({ group: e.target.value as GameFilter['group'] })}>
            <option value="all">All formats</option>
            {GROUP_MENU.map(([v, label]) => <option key={v} value={v}>{label}</option>)}
          </select>
        </label>
      )}
      {has('format') && (
        <label className="sel">
          <span>Format</span>
          <select value={filter.format} onChange={(e) => set({ format: e.target.value as GameFilter['format'] })}>
            {FILTER_FORMATS.map((f) => <option key={f} value={f}>{f === 'all' ? 'All formats' : f}</option>)}
          </select>
        </label>
      )}
      {has('deck') && (
        <label className="sel">
          <span>Deck</span>
          <select value={filter.deckId} onChange={(e) => set({ deckId: e.target.value })}>
            <option value="all">All decks</option>
            <Options options={options?.decks ?? []} value={filter.deckId} />
          </select>
        </label>
      )}
      {has('period') && (
        <label className="sel">
          <span>Period</span>
          <select value={filter.period} onChange={(e) => choosePeriod(e.target.value as Period)}>
            {PERIOD_MENU.map(([p, label]) => <option key={p} value={p}>{label}</option>)}
          </select>
        </label>
      )}
      {has('period') && filter.period === 'custom' && (
        <>
          <label className="sel">
            <span>From</span>
            <input type="date" value={filter.from} max={filter.to || today} onChange={(e) => e.target.value && set({ from: e.target.value })} />
          </label>
          <label className="sel">
            <span>To</span>
            <input type="date" value={filter.to} min={filter.from} max={today} onChange={(e) => e.target.value && set({ to: e.target.value })} />
          </label>
        </>
      )}
      {has('bo') && (
        <div className="seg" role="group" aria-label="Match type">
          {BO_MENU.map(([b, label]) => (
            <button key={b} type="button" className={filter.bo === b ? 'is-on' : ''} aria-pressed={filter.bo === b} onClick={() => set({ bo: b })}>{label}</button>
          ))}
        </div>
      )}
      {has('queue') && (
        <label className="sel">
          <span>Queue</span>
          <select value={filter.queue} onChange={(e) => set({ queue: e.target.value as GameFilter['queue'] })}>
            <option value="all">All queues</option>
            {QUEUE_MENU.map(([v, label]) => <option key={v} value={v}>{label}</option>)}
          </select>
        </label>
      )}
      <button type="button" className="btn btn--ghost fbar__reset" disabled={active === 0} onClick={reset}>Clear filters</button>
    </div>
    </div>
  )
}

/** In place of a page's numbers when it has games but the filters leave none (the bar above it clears them). */
export function FilterEmpty() {
  return <p className="a-empty">No games match these filters. Widen the period or clear the filters.</p>
}
