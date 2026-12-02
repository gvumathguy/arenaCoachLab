import { describe, expect, it } from 'vitest'
import type { Commander, Deck, LimitedRun, MatchResult } from '../models'
import {
  activeFilters, applyFilter, carryQuery, DEFAULT_FILTER, DEFAULT_SEASON_DAY, dayKey, describeFilter, filterFromQuery, filterOptions, filterToQuery,
  gameQueue, isDefaultFilter, PERIOD_MENU, periodRange, type GameFilter,
} from './filters'
import { monthly } from './trends'

/**
 * Every date here is built from local calendar parts (`new Date(y, m, d, h)`), so the
 * expectations hold in any time zone: a period is the player's own calendar day or month.
 */
const local = (y: number, m: number, d: number, h = 0, min = 0) => new Date(y, m - 1, d, h, min).getTime()
const iso = (ms: number) => new Date(ms).toISOString()

let n = 0
const game = (at: number, p: Partial<MatchResult> = {}): MatchResult => {
  const id = p.id ?? `g${++n}`
  return { id, matchId: id, deckId: 'std', playedAt: iso(at), won: true, opponentColors: [], onPlay: true, turns: 7, bo: 'Bo1', ...p }
}
const deck = (id: string, format: Deck['format'], p: Partial<Deck> = {}): Deck => ({ id, name: id, format, colors: [], cards: [], ...p })
const DECKS = [deck('std', 'Standard'), deck('his', 'Historic'), deck('lim', 'Limited'), deck('brw', 'Brawl')]
const f = (p: Partial<GameFilter>): GameFilter => ({ ...DEFAULT_FILTER, ...p })

describe('period menu', () => {
  it('lists the live app’s periods in its order and words (plus the Lab’s Last 7 days)', () => {
    expect(PERIOD_MENU.map(([, label]) => label)).toEqual([
      'All time', 'This month', 'Current season', 'Previous season', 'Last 7 days', 'Last 30 days', 'Last 90 days', 'Custom range…',
    ])
  })
})

describe('periodRange (the player’s local calendar)', () => {
  const now = local(2026, 11, 15, 14, 30)

  it('all time has no bounds', () => {
    expect(periodRange(f({}), now)).toEqual({ start: null, end: null })
  })
  it('this month runs from the 1st to the 1st of next month', () => {
    expect(periodRange(f({ period: 'thisMonth' }), now)).toEqual({ start: local(2026, 11, 1), end: local(2026, 12, 1) })
  })
  it('this month in December ends in January', () => {
    expect(periodRange(f({ period: 'thisMonth' }), local(2026, 12, 31, 23, 59))).toEqual({ start: local(2026, 12, 1), end: local(2027, 1, 1) })
  })
  it('a season starts on the 1st by default (Arena’s ranked seasons), as the live app has it', () => {
    expect(DEFAULT_SEASON_DAY).toBe(1)
    expect(periodRange(f({ period: 'season' }), now)).toEqual({ start: local(2026, 11, 1), end: local(2026, 12, 1) })
    expect(periodRange(f({ period: 'previousSeason' }), now)).toEqual({ start: local(2026, 10, 1), end: local(2026, 11, 1) })
  })
  it('the previous season of January is December of the year before', () => {
    expect(periodRange(f({ period: 'previousSeason' }), local(2027, 1, 10))).toEqual({ start: local(2026, 12, 1), end: local(2027, 1, 1) })
  })
  it('a season day later in the month: before it, the season began last month', () => {
    expect(periodRange(f({ period: 'season' }), now, 20)).toEqual({ start: local(2026, 10, 20), end: local(2026, 11, 20) })
    expect(periodRange(f({ period: 'season' }), local(2026, 11, 20), 20)).toEqual({ start: local(2026, 11, 20), end: local(2026, 12, 20) })
    expect(periodRange(f({ period: 'previousSeason' }), now, 20)).toEqual({ start: local(2026, 9, 20), end: local(2026, 10, 20) })
  })
  it('a season day past the end of a short month is that month’s last day', () => {
    // The live app clamps the same way (dashboard_digest.dart `_seasonStart`).
    expect(periodRange(f({ period: 'season' }), local(2027, 3, 5), 31)).toEqual({ start: local(2027, 2, 28), end: local(2027, 3, 31) })
  })
  it('last N days are whole days ending with today', () => {
    expect(periodRange(f({ period: '30d' }), now)).toEqual({ start: local(2026, 10, 17), end: local(2026, 11, 16) })
    expect(periodRange(f({ period: '90d' }), now)).toEqual({ start: local(2026, 8, 18), end: local(2026, 11, 16) })
    expect(periodRange(f({ period: '7d' }), now)).toEqual({ start: local(2026, 11, 9), end: local(2026, 11, 16) })
  })
  it('a custom range includes both days', () => {
    expect(periodRange(f({ period: 'custom', from: '2026-10-05', to: '2026-10-07' }), now)).toEqual({ start: local(2026, 10, 5), end: local(2026, 10, 8) })
  })
  it('a custom range given backwards is read the right way round', () => {
    expect(periodRange(f({ period: 'custom', from: '2026-10-07', to: '2026-10-05' }), now)).toEqual({ start: local(2026, 10, 5), end: local(2026, 10, 8) })
  })
  it('dayKey is the local day', () => {
    expect(dayKey(local(2026, 3, 9, 23, 59))).toBe('2026-03-09')
    expect(dayKey(local(2026, 3, 9, 0, 0))).toBe('2026-03-09')
  })
})

describe('applyFilter: period', () => {
  const now = local(2026, 11, 15, 14, 30)
  const games = [
    game(local(2026, 9, 30, 23, 59), { id: 'sep-last' }),
    game(local(2026, 10, 1, 0, 0), { id: 'oct-first' }),
    game(local(2026, 10, 31, 23, 59), { id: 'oct-last' }),
    game(local(2026, 11, 1, 0, 0), { id: 'nov-first' }),
    game(local(2026, 11, 15, 9, 0), { id: 'today' }),
  ]
  const ids = (p: Partial<GameFilter>) => applyFilter(games, f(p), DECKS, { now }).map((g) => g.id)

  it('this month and the current season keep games from local midnight on the 1st', () => {
    expect(ids({ period: 'thisMonth' })).toEqual(['nov-first', 'today'])
    expect(ids({ period: 'season' })).toEqual(['nov-first', 'today'])
  })
  it('the previous season is last month, to the last minute of its last day', () => {
    expect(ids({ period: 'previousSeason' })).toEqual(['oct-first', 'oct-last'])
  })
  it('last 30 days', () => {
    expect(ids({ period: '30d' })).toEqual(['oct-last', 'nov-first', 'today'])
  })
  it('a custom range', () => {
    expect(ids({ period: 'custom', from: '2026-09-30', to: '2026-10-01' })).toEqual(['sep-last', 'oct-first'])
  })
  it('all time keeps everything', () => {
    expect(ids({})).toHaveLength(5)
  })
  it('the season day moves the season', () => {
    expect(applyFilter(games, f({ period: 'season' }), DECKS, { now, seasonDay: 20 }).map((g) => g.id)).toEqual(['oct-last', 'nov-first', 'today'])
  })
})

describe('gameQueue (the live app’s Ranked / Play queue / Events)', () => {
  it.each([
    ['Ladder', 'Standard', 'ranked'],
    ['Traditional_Ladder', 'Standard', 'ranked'],
    ['Historic_Ladder', 'Historic', 'ranked'],
    ['Play', 'Standard', 'play'],
    ['Traditional_Play', 'Standard', 'play'],
    ['Constructed_BestOf3', 'Standard', 'play'],
    ['DirectGame', 'Standard', 'play'],
    ['Play_Brawl', 'Brawl', 'play'],
    ['Midweek_Magic_Artisan_20250101', 'Other', 'event'],
    ['PremierDraft_DSK_20240924', 'Limited', 'ranked'],
    ['QuickDraft_DSK_20240924', 'Limited', 'event'],
    [undefined, 'Standard', 'event'],
  ] as const)('%s is %s → %s', (eventId, format, queue) => {
    expect(gameQueue({ eventId }, format)).toBe(queue)
  })
  it('Competitive Brawl is ranked', () => {
    expect(gameQueue({ eventId: 'Play_Brawl', brawlVariant: 'Competitive Brawl' }, 'Brawl')).toBe('ranked')
  })
})

describe('applyFilter: the other filters', () => {
  const now = local(2026, 11, 15, 14, 30)
  const at = local(2026, 11, 10, 12)
  const commanders: Commander[] = [{ id: 'cmd-a', name: 'A', colors: [], deckId: 'brw' }, { id: 'cmd-b', name: 'B', colors: [], deckId: 'brw2' }]
  const runs: LimitedRun[] = [
    { id: 'r1', setName: 'DSK', kind: 'Premier Draft', startedAt: iso(at), wins: 1, losses: 0, active: false, deckId: 'lim', matchIds: ['l1'], picks: [] },
    { id: 'r2', setName: 'FDN', kind: 'Quick Draft', startedAt: iso(at + 1), wins: 0, losses: 1, active: false, deckId: 'lim', matchIds: ['l2'], picks: [] },
  ]
  const games = [
    game(at, { id: 's-ranked', eventId: 'Ladder' }),
    game(at, { id: 's-play-bo3', eventId: 'Traditional_Play', bo: 'Bo3' }),
    game(at, { id: 'h-event', deckId: 'his', eventId: 'Historic_Event_20260101' }),
    // A Standard deck taken into a Historic queue: the game is Historic.
    game(at, { id: 'std-in-historic', format: 'Historic', eventId: 'Historic_Play' }),
    game(at, { id: 'l1', deckId: 'lim', eventId: 'PremierDraft_DSK_20240924' }),
    game(at, { id: 'l2', deckId: 'lim', eventId: 'QuickDraft_FDN_20241112' }),
    game(at, { id: 'b-std', deckId: 'brw', eventId: 'Play_Brawl', brawlVariant: 'Standard Brawl', commander: 'A' }),
    game(at, { id: 'b-his', deckId: 'brw', eventId: 'Play_Brawl_Historic', brawlVariant: 'Historic Brawl', commander: 'B' }),
  ]
  const ids = (p: Partial<GameFilter>) => applyFilter(games, f(p), DECKS, { now, runs, commanders }).map((g) => g.id)

  it('format follows the game, not the deck', () => {
    expect(ids({ format: 'Historic' })).toEqual(['h-event', 'std-in-historic'])
    expect(ids({ format: 'Standard' })).toEqual(['s-ranked', 's-play-bo3'])
  })
  it('Formats (the dashboard’s Constructed / Limited / Brawl)', () => {
    expect(ids({ group: 'constructed' })).toEqual(['s-ranked', 's-play-bo3', 'h-event', 'std-in-historic'])
    expect(ids({ group: 'limited' })).toEqual(['l1', 'l2'])
    expect(ids({ group: 'brawl' })).toEqual(['b-std', 'b-his'])
  })
  it('match type', () => {
    expect(ids({ bo: 'Bo3' })).toEqual(['s-play-bo3'])
  })
  it('queue', () => {
    expect(ids({ queue: 'ranked' })).toEqual(['s-ranked', 'l1'])
    expect(ids({ queue: 'play' })).toEqual(['s-play-bo3', 'std-in-historic', 'b-std', 'b-his'])
    expect(ids({ queue: 'event' })).toEqual(['h-event', 'l2'])
  })
  it('deck', () => {
    expect(ids({ deckId: 'his' })).toEqual(['h-event'])
  })
  it('Brawl variant', () => {
    expect(ids({ variant: 'Historic Brawl' })).toEqual(['b-his'])
  })
  it('commander', () => {
    expect(ids({ commander: 'cmd-a' })).toEqual(['b-std'])
    expect(ids({ commander: 'cmd-gone' })).toEqual([])
  })
  it('Limited set, from the run each game belongs to', () => {
    expect(ids({ set: 'FDN' })).toEqual(['l2'])
  })
  it('filters combine', () => {
    expect(ids({ group: 'constructed', queue: 'play', bo: 'Bo1' })).toEqual(['std-in-historic'])
  })

  describe('filterOptions: only choices with games, with counts', () => {
    it('decks with games under the other filters, most played first', () => {
      const o = filterOptions(games, f({ group: 'constructed' }), DECKS, { now, runs, commanders })
      expect(o.decks).toEqual([{ value: 'std', label: 'std', count: 3 }, { value: 'his', label: 'his', count: 1 }])
    })
    it('the picked deck does not narrow its own menu', () => {
      const o = filterOptions(games, f({ group: 'constructed', deckId: 'his' }), DECKS, { now, runs, commanders })
      expect(o.decks.map((d) => d.value)).toEqual(['std', 'his'])
    })
    it('sets by runs, newest first; commanders and variants by games', () => {
      const o = filterOptions(games, f({}), DECKS, { now, runs, commanders })
      expect(o.sets).toEqual([{ value: 'FDN', label: 'FDN', count: 1 }, { value: 'DSK', label: 'DSK', count: 1 }])
      expect(o.commanders).toEqual([{ value: 'cmd-a', label: 'A', count: 1 }, { value: 'cmd-b', label: 'B', count: 1 }])
      expect(filterOptions(games, f({ variant: 'Standard Brawl' }), DECKS, { now, runs, commanders }).commanders).toEqual([{ value: 'cmd-a', label: 'A', count: 1 }])
      expect(o.variants).toEqual([{ value: 'Standard Brawl', label: 'Standard Brawl', count: 1 }, { value: 'Historic Brawl', label: 'Historic Brawl', count: 1 }])
    })
    it('a period with no games offers nothing', () => {
      const o = filterOptions(games, f({ period: 'previousSeason' }), DECKS, { now, runs, commanders })
      expect(o.decks).toEqual([])
      expect(o.sets).toEqual([])
    })
  })
})

describe('filter query strings (every filter)', () => {
  it('round-trips each filter and leaves defaults out', () => {
    const all: GameFilter = { bo: 'Bo1', period: 'custom', from: '2026-10-01', to: '2026-10-31', deckId: 'd1', format: 'Timeless', queue: 'ranked', group: 'limited', variant: 'Competitive Brawl', set: 'DSK', commander: 'cmd-a' }
    const q = filterToQuery(all)
    expect(q).toBe('bo=Bo1&period=custom&from=2026-10-01&to=2026-10-31&deck=d1&format=Timeless&queue=ranked&formats=limited&variant=competitive&set=DSK&cmdr=cmd-a')
    expect(filterFromQuery(new URLSearchParams(q))).toEqual(all)
  })
  it('a page reads and writes only the filters it offers', () => {
    const q = new URLSearchParams('bo=Bo3&deck=d1&queue=play&period=season')
    expect(filterFromQuery(q, ['period', 'bo'])).toEqual(f({ bo: 'Bo3', period: 'season' }))
    expect(filterToQuery(f({ bo: 'Bo3', deckId: 'd1' }), ['period', 'bo'])).toBe('bo=Bo3')
    expect(isDefaultFilter(f({ deckId: 'd1' }), ['period', 'bo'])).toBe(true)
    expect(isDefaultFilter(f({ deckId: 'd1' }))).toBe(false)
  })
  it('a custom period without both days is all time, and days are dropped for other periods', () => {
    expect(filterFromQuery(new URLSearchParams('period=custom&from=2026-10-01'))).toEqual(DEFAULT_FILTER)
    expect(filterFromQuery(new URLSearchParams('period=custom&from=nope&to=2026-10-01'))).toEqual(DEFAULT_FILTER)
    expect(filterFromQuery(new URLSearchParams('period=30d&from=2026-10-01&to=2026-10-02'))).toEqual(f({ period: '30d' }))
  })
  it('reads the live app’s period names', () => {
    const read = (p: string) => filterFromQuery(new URLSearchParams(`period=${p}`)).period
    expect([read('thisMonth'), read('season'), read('previousSeason'), read('last30'), read('last90'), read('allTime')]).toEqual(['thisMonth', 'season', 'previousSeason', '30d', '90d', 'all'])
  })
})

describe('review fixes', () => {
  it('a link out of the dashboard always names its period and match type, so the page it opens can’t bring back its own', () => {
    expect(carryQuery(DEFAULT_FILTER)).toBe('period=all&bo=all')
    expect(carryQuery(f({ period: '30d', bo: 'Bo3', queue: 'ranked' }))).toBe('period=30d&bo=Bo3')
    expect(carryQuery(f({ period: 'custom', from: '2026-10-01', to: '2026-10-05' }))).toBe('period=custom&from=2026-10-01&to=2026-10-05&bo=all')
    // Explicit defaults read back as the defaults.
    expect(filterFromQuery(new URLSearchParams('period=all&bo=all'))).toEqual(DEFAULT_FILTER)
  })
  it('a custom range written backwards is put the right way round, read or written', () => {
    expect(filterFromQuery(new URLSearchParams('period=custom&from=2026-10-07&to=2026-10-05'))).toEqual(f({ period: 'custom', from: '2026-10-05', to: '2026-10-07' }))
    expect(filterToQuery(f({ period: 'custom', from: '2026-10-07', to: '2026-10-05' }))).toBe('period=custom&from=2026-10-05&to=2026-10-07')
  })
  it('text values from a link are capped at 80 characters', () => {
    const long = 'x'.repeat(200)
    const read = filterFromQuery(new URLSearchParams(`deck=${long}&set=${long}&cmdr=${long}`))
    expect([read.deckId.length, read.set.length, read.commander.length]).toEqual([80, 80, 80])
  })
  it('counts the filters that are set, among a page’s own', () => {
    expect(activeFilters(DEFAULT_FILTER, ['period', 'bo'])).toBe(0)
    expect(activeFilters(f({ period: '30d', bo: 'Bo3', deckId: 'x' }), ['period', 'bo'])).toBe(2)
    expect(activeFilters(f({ period: '30d', bo: 'Bo3', deckId: 'x' }), ['period', 'bo', 'deck'])).toBe(3)
  })
  it('describes what the dashboard’s games are', () => {
    expect(describeFilter(DEFAULT_FILTER)).toBe('all formats')
    expect(describeFilter(f({ group: 'constructed', period: '90d', bo: 'Bo3', queue: 'ranked' }))).toBe('Constructed · Last 90 days · Best of 3 · Ranked')
    expect(describeFilter(f({ period: 'custom', from: '2026-10-01', to: '2026-10-05' }))).toBe('all formats · 2026-10-01 to 2026-10-05')
  })
  it('builds only the menus asked for', () => {
    const at = local(2026, 11, 10, 12)
    const games = [game(at, { id: 'only' })]
    const o = filterOptions(games, DEFAULT_FILTER, DECKS, { now: at }, ['deck'])
    expect(o.decks).toHaveLength(1)
    expect(o).toMatchObject({ variants: [], sets: [], commanders: [] })
    expect(filterOptions(games, DEFAULT_FILTER, DECKS, { now: at }, []).decks).toEqual([])
  })
  it('months are the player’s local months, like the periods', () => {
    const games = [game(local(2026, 10, 31, 23, 59)), game(local(2026, 11, 1, 0, 0)), game(local(2026, 11, 30, 23, 59))]
    expect(monthly(games).map((m) => [m.month, m.games])).toEqual([['2026-10', 1], ['2026-11', 2]])
  })
})
