import { gameVariant, gamesOfCommander } from '../brawl/commanders'
import { nowMs } from '../clock'
import { gamesByRun } from '../limited/runs'
import { classifyEvent } from '../log/eventFormat'
import { BRAWL_VARIANTS, type Bo, type BrawlVariant, type Commander, type Deck, type Format, type LimitedRun, type MatchResult } from '../models'
import { gameFormat } from '../stats'

/**
 * The one filter model behind every filtered page (Dashboard, deck pages, Constructed, Limited,
 * Brawl, Analysis), ported from the live app (dashboard_filter.dart, dashboard_digest.dart
 * `periodRange`, dash_game.dart). A page offers some of these (`FilterKey`s); the rest stay at
 * their defaults. Pure: no React, no storage.
 */

/** The live app's periods, plus the Lab's own Last 7 days. */
export type Period = 'all' | 'thisMonth' | 'season' | 'previousSeason' | '7d' | '30d' | '90d' | 'custom'
/** Which kind of queue a game was in, as the live app splits them (a Direct Challenge is a play queue). */
export type Queue = 'ranked' | 'play' | 'event'
/** The dashboard's Formats filter: a whole section. */
export type FormatGroup = 'constructed' | 'limited' | 'brawl'

export interface GameFilter {
  bo: 'all' | Bo
  period: Period
  /** A custom period's first and last day (`yyyy-mm-dd`, the player's local days); '' otherwise. */
  from: string
  to: string
  deckId: string | 'all'
  format: Format | 'all'
  queue: 'all' | Queue
  group: 'all' | FormatGroup
  variant: 'all' | BrawlVariant
  /** Limited: a run's set (`LimitedRun.setName`). */
  set: string | 'all'
  /** Brawl: a commander's id. */
  commander: string | 'all'
}

export const DEFAULT_FILTER: GameFilter = {
  bo: 'all', period: 'all', from: '', to: '', deckId: 'all', format: 'all', queue: 'all', group: 'all', variant: 'all', set: 'all', commander: 'all',
}

/** A filter a page can offer. `period` carries the custom range's days. */
export type FilterKey = 'bo' | 'period' | 'deck' | 'format' | 'queue' | 'group' | 'variant' | 'set' | 'commander'
export const ALL_FILTER_KEYS: readonly FilterKey[] = ['bo', 'period', 'deck', 'format', 'queue', 'group', 'variant', 'set', 'commander']

/** The fields of `GameFilter` behind each key. */
const FIELDS: Record<FilterKey, readonly (keyof GameFilter)[]> = {
  bo: ['bo'], period: ['period', 'from', 'to'], deck: ['deckId'], format: ['format'], queue: ['queue'], group: ['group'], variant: ['variant'], set: ['set'], commander: ['commander'],
}
/** The query parameters behind each key (the live app's names where it has one). */
const PARAMS: Record<FilterKey, readonly string[]> = {
  bo: ['bo'], period: ['period', 'from', 'to'], deck: ['deck'], format: ['format'], queue: ['queue'], group: ['formats'], variant: ['variant'], set: ['set'], commander: ['cmdr'],
}
/** Every query parameter the filters in `keys` own. */
export const filterParams = (keys: readonly FilterKey[] = ALL_FILTER_KEYS): string[] => keys.flatMap((k) => PARAMS[k])

/** The period menu, in the live app's order and words (`periodMenu`); Last 7 days is the Lab's. */
export const PERIOD_MENU: readonly (readonly [Period, string])[] = [
  ['all', 'All time'], ['thisMonth', 'This month'], ['season', 'Current season'], ['previousSeason', 'Previous season'],
  ['7d', 'Last 7 days'], ['30d', 'Last 30 days'], ['90d', 'Last 90 days'], ['custom', 'Custom range…'],
]
/** The live app's match type choices (`MatchTypeTabs`): All, Best of 3, Best of 1. */
export const BO_MENU: readonly (readonly [GameFilter['bo'], string])[] = [['all', 'All'], ['Bo3', 'Best of 3'], ['Bo1', 'Best of 1']]
/** The live app's queues (`DashQueue`). */
export const QUEUE_MENU: readonly (readonly [Queue, string])[] = [['ranked', 'Ranked'], ['play', 'Play queue'], ['event', 'Events']]
/** The dashboard's Formats (`dashFormats`). */
export const GROUP_MENU: readonly (readonly [FormatGroup, string])[] = [['constructed', 'Constructed'], ['limited', 'Limited'], ['brawl', 'Brawl']]
/** Every format a game can be filed under, in menu order (the filter bar lists the same). */
export const FILTER_FORMATS: readonly GameFilter['format'][] = ['all', 'Standard', 'Historic', 'Pioneer', 'Timeless', 'Other', 'Limited', 'Brawl']

const BOS: readonly GameFilter['bo'][] = ['all', 'Bo1', 'Bo3']
const PERIODS: readonly Period[] = PERIOD_MENU.map(([p]) => p)
/** The live app's own period names in a link (`?period=last30`). */
const LIVE_PERIODS: Record<string, Period> = { allTime: 'all', last30: '30d', last90: '90d' }
const QUEUES: readonly GameFilter['queue'][] = ['all', 'ranked', 'play', 'event']
const GROUPS: readonly GameFilter['group'][] = ['all', 'constructed', 'limited', 'brawl']
/** A variant in the URL: `?variant=historic`. */
const variantSlug = (v: BrawlVariant) => v.split(' ')[0].toLowerCase()
const DAY_RE = /^\d{4}-\d{2}-\d{2}$/
/** The longest deck id, set or commander id read from a link. */
const MAX_TEXT = 80

/** A local day as `yyyy-mm-dd`. */
export function dayKey(ms: number): string {
  const d = new Date(ms)
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}
/** Local midnight of a `yyyy-mm-dd` day (plus `add` days), or null when it isn't a real day. */
function dayStart(key: string, add = 0): number | null {
  if (!DAY_RE.test(key)) return null
  const [y, m, d] = key.split('-').map(Number)
  const t = new Date(y, m - 1, d + add).getTime()
  return Number.isFinite(t) && new Date(y, m - 1, d).getMonth() === m - 1 ? t : null
}

/** A custom range's days, first day first (a range picked or linked backwards is put right). */
function orderedDays(a: string, b: string): Pick<GameFilter, 'from' | 'to'> {
  const [from, to] = [a, b].sort()
  return { from, to }
}

/** Reads a filter from a query string; unknown values fall back to the default. Only the filters in `keys` are read. */
export function filterFromQuery(q: URLSearchParams, keys: readonly FilterKey[] = ALL_FILTER_KEYS): GameFilter {
  const pick = <T extends string>(key: string, ok: readonly T[], dflt: T): T => {
    const v = q.get(key) as T | null
    return v !== null && ok.includes(v) ? v : dflt
  }
  const text = (key: string) => q.get(key)?.trim().slice(0, MAX_TEXT) || 'all'
  const f: GameFilter = { ...DEFAULT_FILTER }
  const has = (k: FilterKey) => keys.includes(k)
  if (has('bo')) f.bo = pick('bo', BOS, DEFAULT_FILTER.bo)
  if (has('period')) {
    const raw = q.get('period') ?? ''
    f.period = pick('period', PERIODS, LIVE_PERIODS[raw] ?? DEFAULT_FILTER.period)
    if (f.period === 'custom') {
      const from = q.get('from') ?? '', to = q.get('to') ?? ''
      // As the live app: a custom period without both of its days is all time.
      if (dayStart(from) === null || dayStart(to) === null) f.period = 'all'
      else Object.assign(f, orderedDays(from, to))
    }
  }
  if (has('deck')) f.deckId = text('deck')
  if (has('format')) f.format = pick('format', FILTER_FORMATS, DEFAULT_FILTER.format)
  if (has('queue')) f.queue = pick('queue', QUEUES, DEFAULT_FILTER.queue)
  if (has('group')) f.group = pick('formats', GROUPS, DEFAULT_FILTER.group)
  if (has('variant')) f.variant = BRAWL_VARIANTS.find((v) => variantSlug(v) === q.get('variant')) ?? 'all'
  if (has('set')) f.set = text('set')
  if (has('commander')) f.commander = text('cmdr')
  return f
}

/** The query string for a filter, leaving out defaults ('' for the default filter) and filters not in `keys`. */
export function filterToQuery(f: GameFilter, keys: readonly FilterKey[] = ALL_FILTER_KEYS): string {
  const out = new URLSearchParams()
  const has = (k: FilterKey) => keys.includes(k)
  if (has('bo') && f.bo !== 'all') out.set('bo', f.bo)
  if (has('period') && f.period !== 'all') {
    out.set('period', f.period)
    if (f.period === 'custom') {
      const days = orderedDays(f.from, f.to)
      out.set('from', days.from)
      out.set('to', days.to)
    }
  }
  if (has('deck') && f.deckId !== 'all') out.set('deck', f.deckId)
  if (has('format') && f.format !== 'all') out.set('format', f.format)
  if (has('queue') && f.queue !== 'all') out.set('queue', f.queue)
  if (has('group') && f.group !== 'all') out.set('formats', f.group)
  if (has('variant') && f.variant !== 'all') out.set('variant', variantSlug(f.variant))
  if (has('set') && f.set !== 'all') out.set('set', f.set)
  if (has('commander') && f.commander !== 'all') out.set('cmdr', f.commander)
  return out.toString()
}

/** Whether none of the filters in `keys` is set. */
export function isDefaultFilter(f: GameFilter, keys: readonly FilterKey[] = ALL_FILTER_KEYS): boolean {
  return keys.every((k) => FIELDS[k].every((field) => f[field] === DEFAULT_FILTER[field]))
}

/** How many of the filters in `keys` are set. */
export function activeFilters(f: GameFilter, keys: readonly FilterKey[] = ALL_FILTER_KEYS): number {
  return keys.filter((k) => !isDefaultFilter(f, [k])).length
}

/**
 * The period and match type for a link from one filtered page into another (the dashboard into a
 * format, a deck or Analysis). Both are always named, defaults too, so the page that opens shows the
 * same games instead of bringing back its own remembered filter.
 */
export function carryQuery(f: GameFilter): string {
  const out = new URLSearchParams(filterToQuery({ ...DEFAULT_FILTER, period: f.period, from: f.from, to: f.to }, ['period']) || 'period=all')
  out.set('bo', f.bo)
  return out.toString()
}

/** What the dashboard's games are, in the menus' words: "all formats", or "Constructed · Last 90 days · Best of 3 · Ranked". */
export function describeFilter(f: GameFilter): string {
  const label = <T extends string>(menu: readonly (readonly [T, string])[], v: string) => menu.find(([k]) => k === v)?.[1]
  return [
    label(GROUP_MENU, f.group) ?? 'all formats',
    f.period === 'all' ? undefined : f.period === 'custom' ? `${f.from} to ${f.to}` : label(PERIOD_MENU, f.period),
    f.bo === 'all' ? undefined : label(BO_MENU, f.bo),
    label(QUEUE_MENU, f.queue),
  ].filter(Boolean).join(' · ')
}

/** `f` with every filter in `keys` back at its default. */
export function clearFilters(f: GameFilter, keys: readonly FilterKey[]): GameFilter {
  const out = { ...f }
  for (const k of keys) for (const field of FIELDS[k]) Object.assign(out, { [field]: DEFAULT_FILTER[field] })
  return out
}

// ---------------------------------------------------------------------------
// Periods

/**
 * A season starts on this day of each month. The live app's default (settings_store.dart
 * `seasonDay`: 1, Arena's ranked seasons); the live app also lets the player pick 1–28 in
 * Settings, which the Lab doesn't have yet.
 */
export const DEFAULT_SEASON_DAY = 1

/** A span [start, end) in ms; null is unbounded. */
export interface PeriodRange {
  start: number | null
  end: number | null
}

/** The season start in a month: `day`, or the month's last day when it is shorter (the live app's `_seasonStart`). */
function seasonStart(year: number, month: number, day: number): Date {
  const last = new Date(year, month + 1, 0).getDate()
  return new Date(year, month, Math.min(day, last))
}

/**
 * A period as times around `now`, in the player's local calendar (the live app's `periodRange`):
 * months and seasons start at local midnight, "last N days" are N whole days ending with today,
 * and a custom range includes both of its days.
 */
export function periodRange(f: Pick<GameFilter, 'period' | 'from' | 'to'>, now: number, seasonDay = DEFAULT_SEASON_DAY): PeriodRange {
  const d = new Date(now)
  const y = d.getFullYear(), m = d.getMonth(), day = d.getDate()
  const at = (date: Date) => date.getTime()
  switch (f.period) {
    case 'all':
      return { start: null, end: null }
    case 'thisMonth':
      return { start: at(new Date(y, m, 1)), end: at(new Date(y, m + 1, 1)) }
    case 'season':
    case 'previousSeason': {
      let s = seasonStart(y, m, seasonDay)
      if (at(s) > at(new Date(y, m, day))) s = seasonStart(y, m - 1, seasonDay)
      if (f.period === 'season') return { start: at(s), end: at(seasonStart(s.getFullYear(), s.getMonth() + 1, seasonDay)) }
      return { start: at(seasonStart(s.getFullYear(), s.getMonth() - 1, seasonDay)), end: at(s) }
    }
    case '7d':
    case '30d':
    case '90d': {
      const n = Number.parseInt(f.period, 10)
      return { start: at(new Date(y, m, day + 1 - n)), end: at(new Date(y, m, day + 1)) }
    }
    case 'custom': {
      const today = dayKey(now)
      const [a, b] = [dayStart(f.from) === null ? today : f.from, dayStart(f.to) === null ? today : f.to].sort()
      return { start: dayStart(a), end: dayStart(b, 1) }
    }
  }
}

/** The custom range a fresh "Custom range…" starts with: the last two weeks, as the live app's date picker opens. */
export function defaultCustomRange(now: number): Pick<GameFilter, 'from' | 'to'> {
  const d = new Date(now)
  return { from: dayKey(new Date(d.getFullYear(), d.getMonth(), d.getDate() - 14).getTime()), to: dayKey(now) }
}

// ---------------------------------------------------------------------------
// What a game is

/** The section a format belongs to. */
export function formatGroup(f: Format | undefined): FormatGroup | undefined {
  return f === undefined ? undefined : f === 'Limited' ? 'limited' : f === 'Brawl' ? 'brawl' : 'constructed'
}

/**
 * The queue a game was in, as the live app reads it (dash_game.dart): a ranked ladder, else a
 * play queue (`Play`, `BestOf`, a Direct Challenge; never for Limited), else an event (drafts,
 * Midweek Magic… and games whose event the log didn't give).
 */
export function gameQueue(m: Pick<MatchResult, 'eventId' | 'brawlVariant'>, format: Format | undefined): Queue {
  const id = m.eventId ?? ''
  if ((id && classifyEvent(id).ranked) || m.brawlVariant === 'Competitive Brawl') return 'ranked'
  return format !== 'Limited' && /Play|BestOf|DirectGame/i.test(id) ? 'play' : 'event'
}

/** What the filters read beside the games. */
export interface FilterContext {
  /** Limited runs (the Set filter): each game's set is its run's. */
  runs?: readonly LimitedRun[]
  /** Brawl commanders (the Commander filter). */
  commanders?: readonly Commander[]
  /** Now, in ms: the Lab's clock unless given (tests). */
  now?: number
  seasonDay?: number
}

/** `games` that pass every filter in `f`. A game is filed under the format it was played in (`gameFormat`), not its deck's. */
export function applyFilter(games: readonly MatchResult[], f: GameFilter, decks: readonly Deck[], ctx: FilterContext = {}): MatchResult[] {
  const { start, end } = periodRange(f, ctx.now ?? nowMs(), ctx.seasonDay)
  const byId = new Map(decks.map((d) => [d.id, d]))
  const deckOf = (id: string) => byId.get(id)
  // Worked out once, and only for the filters that are set.
  let inSet: Set<string> | null = null
  if (f.set !== 'all') {
    const by = gamesByRun(ctx.runs ?? [], games)
    inSet = new Set((ctx.runs ?? []).filter((r) => r.setName === f.set).flatMap((r) => by.get(r.id) ?? []).map((g) => g.id))
  }
  let withCommander: Set<string> | null = null
  if (f.commander !== 'all') {
    const c = (ctx.commanders ?? []).find((x) => x.id === f.commander)
    withCommander = new Set(c ? gamesOfCommander(c, games, deckOf).map((g) => g.id) : [])
  }
  return games.filter((m) => {
    if (f.bo !== 'all' && (m.bo ?? 'Bo1') !== f.bo) return false
    if (f.deckId !== 'all' && m.deckId !== f.deckId) return false
    if (inSet && !inSet.has(m.id)) return false
    if (withCommander && !withCommander.has(m.id)) return false
    if (start !== null || end !== null) {
      const t = Date.parse(m.playedAt)
      if (!Number.isFinite(t) || (start !== null && t < start) || (end !== null && t >= end)) return false
    }
    if (f.format === 'all' && f.group === 'all' && f.queue === 'all' && f.variant === 'all') return true
    const format = gameFormat(m, deckOf)
    if (f.format !== 'all' && format !== f.format) return false
    if (f.group !== 'all' && formatGroup(format) !== f.group) return false
    if (f.queue !== 'all' && gameQueue(m, format) !== f.queue) return false
    if (f.variant !== 'all' && (format !== 'Brawl' || gameVariant(m, deckOf(m.deckId)) !== f.variant)) return false
    return true
  })
}

// ---------------------------------------------------------------------------
// What the menus offer

export interface FilterOption {
  value: string
  label: string
  /** Games (decks, commanders, variants) or runs (sets) under the other filters. */
  count: number
}

export interface FilterOptions {
  decks: FilterOption[]
  variants: FilterOption[]
  sets: FilterOption[]
  commanders: FilterOption[]
}

/**
 * What the Deck, Variant, Set and Commander menus offer, as the live app builds them
 * (filter_options.dart): only choices with games under the other filters and the period, with
 * their counts. A menu's own pick doesn't narrow it, and stays listed.
 */
export function filterOptions(games: readonly MatchResult[], f: GameFilter, decks: readonly Deck[], ctx: FilterContext = {}, want: readonly FilterKey[] = ['deck', 'variant', 'set', 'commander']): FilterOptions {
  const byId = new Map(decks.map((d) => [d.id, d]))
  const without = (patch: Partial<GameFilter>) => applyFilter(games, { ...f, ...patch }, decks, ctx)
  const counted = (keys: readonly string[]) => {
    const n = new Map<string, number>()
    for (const k of keys) n.set(k, (n.get(k) ?? 0) + 1)
    return n
  }
  const byCount = (a: FilterOption, b: FilterOption) => b.count - a.count || a.label.localeCompare(b.label)
  const out: FilterOptions = { decks: [], variants: [], sets: [], commanders: [] }

  if (want.includes('deck')) {
    const perDeck = counted(without({ deckId: 'all' }).map((g) => g.deckId))
    out.decks = [...perDeck].filter(([id]) => byId.has(id)).map(([id, count]) => ({ value: id, label: byId.get(id)!.name, count })).sort(byCount)
    // The picked deck stays in its menu by name, even when the other filters leave it no games.
    if (f.deckId !== 'all' && byId.has(f.deckId) && !perDeck.has(f.deckId)) out.decks.push({ value: f.deckId, label: byId.get(f.deckId)!.name, count: 0 })
  }

  if (want.includes('variant')) {
    const brawl = without({ variant: 'all' }).filter((g) => gameFormat(g, (id) => byId.get(id)) === 'Brawl')
    const perVariant = counted(brawl.map((g) => gameVariant(g, byId.get(g.deckId))))
    out.variants = BRAWL_VARIANTS.filter((v) => perVariant.has(v)).map((v) => ({ value: v, label: v, count: perVariant.get(v)! }))
  }

  if (want.includes('set')) {
    // Sets count runs, not games, newest first.
    const played = gamesByRun(ctx.runs ?? [], without({ set: 'all' }))
    const sets = new Map<string, { count: number; newest: string }>()
    for (const r of ctx.runs ?? []) {
      if (!played.has(r.id)) continue
      const s = sets.get(r.setName) ?? { count: 0, newest: '' }
      sets.set(r.setName, { count: s.count + 1, newest: r.startedAt > s.newest ? r.startedAt : s.newest })
    }
    out.sets = [...sets].sort(([a, x], [b, y]) => y.newest.localeCompare(x.newest) || a.localeCompare(b)).map(([value, s]) => ({ value, label: value, count: s.count }))
  }

  if (want.includes('commander')) {
    const anyCommander = without({ commander: 'all' })
    out.commanders = (ctx.commanders ?? [])
      .map((c) => ({ value: c.id, label: c.name, count: gamesOfCommander(c, anyCommander, (id) => byId.get(id)).length }))
      .filter((o) => o.count > 0 || o.value === f.commander)
      .sort(byCount)
  }
  return out
}
