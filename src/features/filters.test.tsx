import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it } from 'vitest'
import { applyFilter, DEFAULT_FILTER, filterOptions, type GameFilter } from '../core/analysis/filters'
import { summary } from '../core/analysis/summary'
import { FIXTURE_COMMANDERS, FIXTURE_DECKS, FIXTURE_MATCHES, FIXTURE_RUNS } from '../core/fixtures'
import { gamesOfRun } from '../core/limited/runs'
import { formatRecord, gameFormat, matchCount, record } from '../core/stats'
import { renderApp } from '../test/renderApp'

/**
 * The filters on the Dashboard, the format pages and the deck pages. What a period means is
 * tested in core/analysis/filters.test.ts; here every expected number comes from the same
 * filter the page uses, so these hold in any time zone.
 */

const CTX = { runs: FIXTURE_RUNS, commanders: FIXTURE_COMMANDERS }
const deckOf = (id: string) => FIXTURE_DECKS.find((d) => d.id === id)
const inFormat = (format: string) => FIXTURE_MATCHES.filter((m) => gameFormat(m, deckOf) === format)
const filtered = (p: Partial<GameFilter>, games = FIXTURE_MATCHES) => applyFilter(games, { ...DEFAULT_FILTER, ...p }, FIXTURE_DECKS, CTX)
/** A custom range long before the demo games. */
const NOTHING = 'period=custom&from=2020-01-01&to=2020-01-02'

const bar = () => screen.findByRole('group', { name: 'Filters' })
const select = async (label: RegExp) => within(await bar()).getByLabelText(label)
/** The page header's line under the title. */
const sub = () => document.querySelector('.phead__sub')
const optionValues = (el: HTMLElement) => within(el).getAllByRole('option').map((o) => (o as HTMLOptionElement).value)

beforeEach(() => sessionStorage.clear())

describe('Dashboard filters', () => {
  it('offers the live app’s filters: Formats, Period, match type and Queue', async () => {
    renderApp('/app')
    const b = await bar()
    expect(optionValues(within(b).getByLabelText('Formats'))).toEqual(['all', 'constructed', 'limited', 'brawl'])
    expect(within(within(b).getByLabelText('Period')).getAllByRole('option').map((o) => o.textContent)).toEqual([
      'All time', 'This month', 'Current season', 'Previous season', 'Last 7 days', 'Last 30 days', 'Last 90 days', 'Custom range…',
    ])
    expect(within(within(b).getByRole('group', { name: 'Match type' })).getAllByRole('button').map((x) => x.textContent)).toEqual(['All', 'Best of 3', 'Best of 1'])
    expect(within(within(b).getByLabelText('Queue')).getAllByRole('option').map((o) => o.textContent)).toEqual(['All queues', 'Ranked', 'Play queue', 'Events'])
    expect(within(b).getByRole('button', { name: 'Clear filters' })).toBeDisabled()
  })

  it('every number follows the period', async () => {
    renderApp('/app')
    await userEvent.selectOptions(await select(/period/i), '30d')
    const games = filtered({ period: '30d' })
    expect(games.length).toBeGreaterThan(0)
    expect(games.length).toBeLessThan(FIXTURE_MATCHES.length)
    await waitFor(() => expect(screen.getByTestId('stat-games')).toHaveTextContent(`${games.length} games`))
    const grid = screen.getByRole('list', { name: /key numbers/i })
    expect(within(grid).getByText(`${summary(games).matches}`)).toBeInTheDocument()
    expect(within(grid).getByText(`${games.length} games`)).toBeInTheDocument()
  })

  it('Queue splits the demo games into ranked, play queue and events', async () => {
    const [ranked, play, event] = (['ranked', 'play', 'event'] as const).map((queue) => filtered({ queue }).length)
    expect(Math.min(ranked, play, event)).toBeGreaterThan(0)
    expect(ranked + play + event).toBe(FIXTURE_MATCHES.length)
    renderApp('/app?queue=play')
    expect(await screen.findByTestId('stat-games')).toHaveTextContent(`${play} games`)
  })

  it('Formats and match type narrow the format strip, and its links carry the period and match type', async () => {
    renderApp('/app?formats=constructed&bo=Bo3&period=90d')
    const strip = await screen.findByRole('list', { name: 'Your formats' })
    const names = within(strip).getAllByRole('link').map((a) => a.querySelector('.fstrip__name')!.textContent)
    expect(names.length).toBeGreaterThan(0)
    expect(names).not.toContain('Limited')
    expect(names).not.toContain('Brawl')
    const pioneer = within(strip).getByRole('link', { name: /Pioneer/ })
    expect(pioneer).toHaveAttribute('href', '/app/constructed/Pioneer?bo=Bo3&period=90d')
    expect(pioneer).toHaveTextContent(formatRecord(record(filtered({ bo: 'Bo3', period: '90d', format: 'Pioneer' }))))
    expect(screen.getByTestId('stat-games')).toHaveTextContent(`${filtered({ group: 'constructed', bo: 'Bo3', period: '90d' }).length} games · Constructed`)
  })

  it('says when the filters hide every game, and Clear filters brings them back', async () => {
    renderApp(`/app?${NOTHING}`)
    expect(await screen.findByText(/no games match these filters/i)).toBeInTheDocument()
    expect(screen.queryByRole('list', { name: /key numbers/i })).toBeNull()
    // A custom range shows its two days.
    expect(await select(/^from$/i)).toHaveValue('2020-01-01')
    expect(await select(/^to$/i)).toHaveValue('2020-01-02')
    await userEvent.click(within(await bar()).getByRole('button', { name: 'Clear filters' }))
    expect(await screen.findByRole('list', { name: /key numbers/i })).toBeInTheDocument()
    expect(screen.queryByText(/no games match these filters/i)).toBeNull()
    expect(screen.getByTestId('stat-games')).toHaveTextContent(`${FIXTURE_MATCHES.length} games · all formats`)
  })

  it('choosing Custom range starts with the last two weeks', async () => {
    renderApp('/app')
    await userEvent.selectOptions(await select(/period/i), 'custom')
    const from = (await select(/^from$/i)) as HTMLInputElement
    const to = (await select(/^to$/i)) as HTMLInputElement
    expect(to.value).toMatch(/^2026-(11-30|12-01)$/)
    expect(Math.round((Date.parse(to.value) - Date.parse(from.value)) / 86_400_000)).toBe(14)
  })

  it('remembers the filter for the session, per page', async () => {
    const first = renderApp('/app')
    await userEvent.selectOptions(await select(/queue/i), 'ranked')
    await userEvent.click(within(await bar()).getByRole('button', { name: 'Best of 1' }))
    await waitFor(() => expect(JSON.parse(sessionStorage.getItem('acl-dashboard-filter')!)).toBe('bo=Bo1&queue=ranked'))
    first.unmount()
    renderApp('/app')
    expect(await select(/queue/i)).toHaveValue('ranked')
    expect(within(await bar()).getByRole('button', { name: 'Best of 1' })).toHaveAttribute('aria-pressed', 'true')
    // Another page's filter is its own.
    expect(sessionStorage.getItem('acl-constructed-filter')).toBeNull()
  })
})

describe('Constructed filters', () => {
  const base = inFormat('Historic')

  it('offers Deck, Period, match type and Queue; decks are the ones played, with their games', async () => {
    renderApp('/app/constructed/Historic')
    const deck = await select(/deck/i)
    const o = filterOptions(base, DEFAULT_FILTER, FIXTURE_DECKS, CTX).decks
    expect(o.length).toBeGreaterThan(0)
    expect(within(deck).getAllByRole('option').map((x) => x.textContent)).toEqual(['All decks', ...o.map((d) => `${d.label} (${d.count})`)])
    expect(await select(/period/i)).toBeInTheDocument()
    expect(await select(/queue/i)).toBeInTheDocument()
    expect(within(await bar()).getByRole('group', { name: 'Match type' })).toBeInTheDocument()
  })

  it('the header, results and deck cards follow the filter', async () => {
    const o = filterOptions(base, DEFAULT_FILTER, FIXTURE_DECKS, CTX).decks[0]
    renderApp(`/app/constructed/Historic?bo=Bo3&deck=${o.value}`)
    const games = filtered({ bo: 'Bo3', deckId: o.value }, base)
    expect(games.length).toBeGreaterThan(0)
    await waitFor(() => expect(sub()).toHaveTextContent(`${games.length} games with 1 deck`))
    const results = screen.getByRole('region', { name: 'Results' })
    expect(results).toHaveTextContent(formatRecord(record(games)))
    const cards = within(screen.getByRole('heading', { name: 'Historic decks' }).parentElement!).getAllByRole('link')
    expect(cards).toHaveLength(1)
    expect(cards[0]).toHaveTextContent(formatRecord(record(games)))
  })

  it('the format tabs keep the filter', async () => {
    renderApp('/app/constructed/Historic?bo=Bo3&period=90d')
    const tabs = await screen.findByRole('navigation', { name: 'Formats' })
    expect(within(tabs).getByRole('link', { name: 'Standard' })).toHaveAttribute('href', '/app/constructed/Standard?bo=Bo3&period=90d')
  })

  it('a deck not played in this format falls back to all decks', async () => {
    renderApp('/app/constructed/Historic?deck=ember-rush')
    expect(await select(/deck/i)).toHaveValue('all')
    await waitFor(() => expect(sub()).toHaveTextContent(`${base.length} games with`))
  })

  it('says when the filters hide every game', async () => {
    renderApp(`/app/constructed/Historic?${NOTHING}`)
    expect(await screen.findByText(/no games match these filters/i)).toBeInTheDocument()
    expect(screen.queryByText(/no historic games yet/i)).toBeNull()
  })
})

describe('Limited filters', () => {
  const base = inFormat('Limited')

  it('offers Set (with its runs), Period and match type', async () => {
    renderApp('/app/limited')
    const sets = filterOptions(base, DEFAULT_FILTER, FIXTURE_DECKS, CTX).sets
    expect(sets.length).toBeGreaterThan(1)
    expect(within(await select(/^set$/i)).getAllByRole('option').map((x) => x.textContent)).toEqual(['All sets', ...sets.map((s) => `${s.label} (${s.count} run${s.count === 1 ? '' : 's'})`)])
    expect(within(await bar()).queryByLabelText(/queue/i)).toBeNull()
  })

  it('picking a set keeps only its runs and games', async () => {
    const set = filterOptions(base, DEFAULT_FILTER, FIXTURE_DECKS, CTX).sets.find((s) => s.count > 1)!
    renderApp('/app/limited')
    await userEvent.selectOptions(await select(/^set$/i), set.value)
    const runs = FIXTURE_RUNS.filter((r) => r.setName === set.value)
    const games = filtered({ set: set.value }, base)
    expect(games).toHaveLength(runs.flatMap((r) => gamesOfRun(r, base)).length)
    await waitFor(() => expect(within(screen.getByRole('list', { name: 'Runs' })).getAllByRole('listitem')).toHaveLength(runs.length))
    expect(screen.getByRole('region', { name: 'Results' })).toHaveTextContent(formatRecord(record(games)))
    expect(screen.getByText('Finished runs').nextElementSibling).toHaveTextContent(`${runs.filter((r) => !r.active).length}`)
  })

  it('says when the filters hide every game', async () => {
    renderApp(`/app/limited?${NOTHING}`)
    expect(await screen.findByText(/no games match these filters/i)).toBeInTheDocument()
    expect(screen.queryByRole('list', { name: 'Runs' })).toBeNull()
  })
})

describe('Brawl filters', () => {
  const base = inFormat('Brawl')

  it('offers Commander, Deck, Period and Queue, and no match type (Brawl is best of 1)', async () => {
    renderApp('/app/brawl')
    const b = await bar()
    const o = filterOptions(base, DEFAULT_FILTER, FIXTURE_DECKS, CTX).commanders
    expect(o).toHaveLength(FIXTURE_COMMANDERS.length)
    expect(within(within(b).getByLabelText('Commander')).getAllByRole('option').map((x) => x.textContent)).toEqual(['All commanders', ...o.map((c) => `${c.label} (${c.count})`)])
    expect(within(b).getByLabelText('Deck')).toBeInTheDocument()
    expect(within(b).getByLabelText('Period')).toBeInTheDocument()
    expect(within(b).getByLabelText('Queue')).toBeInTheDocument()
    expect(within(b).queryByRole('group', { name: 'Match type' })).toBeNull()
  })

  it('picking a commander keeps only that commander’s games', async () => {
    const c = FIXTURE_COMMANDERS[1]
    renderApp('/app/brawl')
    await userEvent.selectOptions(await select(/commander/i), c.id)
    const games = filtered({ commander: c.id }, base)
    expect(games.length).toBeGreaterThan(0)
    await waitFor(() => expect(within(screen.getByRole('list', { name: 'Commanders' })).getAllByRole('listitem')).toHaveLength(1))
    expect(within(screen.getByRole('list', { name: 'Commanders' })).getByRole('link', { name: new RegExp(c.name) })).toHaveTextContent(formatRecord(record(games)))
    expect(screen.getByRole('region', { name: 'Results' })).toHaveTextContent(formatRecord(record(games)))
    expect(within(screen.getByRole('list', { name: 'Brawl decks' })).getAllByRole('listitem')).toHaveLength(1)
  })

  it('says when the filters hide every game', async () => {
    renderApp(`/app/brawl?${NOTHING}`)
    expect(await screen.findByText(/no games match these filters/i)).toBeInTheDocument()
  })
})

describe('Deck page filters', () => {
  const id = 'gilded-bastion'
  const base = FIXTURE_MATCHES.filter((m) => m.deckId === id)

  it('offers Period and match type; the record, win rate and recent games follow them', async () => {
    renderApp(`/app/decks/${id}`)
    expect(await screen.findByTestId('deck-record')).toHaveTextContent(formatRecord(record(base)))
    await userEvent.click(within(await bar()).getByRole('button', { name: 'Best of 3' }))
    const games = filtered({ bo: 'Bo3' }, base)
    expect(matchCount(record(games))).toBeGreaterThan(0)
    await waitFor(() => expect(screen.getByTestId('deck-record')).toHaveTextContent(formatRecord(record(games))))
    expect(within(await bar()).getByLabelText('Period')).toBeInTheDocument()
    expect(within(await bar()).queryByLabelText('Deck')).toBeNull()
    for (const li of within(screen.getByRole('list', { name: 'Recent games' })).getAllByRole('listitem')) {
      expect(games.some((g) => within(li).getByRole('link').getAttribute('href')!.includes(encodeURIComponent(g.matchId ?? g.id)))).toBe(true)
    }
  })

  it('switching deck or view keeps the filter, and the format chips keep theirs', async () => {
    renderApp(`/app/decks/${id}?bo=Bo3`)
    expect(await screen.findByRole('link', { name: 'Suggestions' })).toHaveAttribute('href', `/app/decks/${id}/suggestions?bo=Bo3`)
    await userEvent.click(screen.getByRole('tab', { name: /mindsilt/i }))
    expect(await screen.findByRole('heading', { level: 1, name: /mindsilt/i })).toBeInTheDocument()
    expect(within(await bar()).getByRole('button', { name: 'Best of 3' })).toHaveAttribute('aria-pressed', 'true')
    expect(screen.getByTestId('deck-record')).toHaveTextContent(formatRecord(record(filtered({ bo: 'Bo3', deckId: 'mindsilt' }))))
  })

  it('says when the filters hide every game, and keeps the decklist', async () => {
    renderApp(`/app/decks/${id}?${NOTHING}`)
    expect(await screen.findByText(/no games match these filters/i)).toBeInTheDocument()
    expect(screen.queryByTestId('deck-record')).toBeNull()
    expect(screen.getByRole('heading', { name: 'Decklist' })).toBeInTheDocument()
  })
})

describe('Analysis periods', () => {
  it('has the live app’s periods, with a custom range', async () => {
    renderApp('/app/analysis?period=previousSeason')
    const games = filtered({ period: 'previousSeason' })
    expect(await screen.findByRole('heading', { level: 1, name: `${games.length} games` })).toBeInTheDocument()
    await userEvent.selectOptions(await select(/period/i), 'thisMonth')
    expect(await screen.findByRole('heading', { level: 1, name: `${filtered({ period: 'thisMonth' }).length} games` })).toBeInTheDocument()
    await userEvent.selectOptions(await select(/period/i), 'custom')
    expect(await select(/^from$/i)).toBeInTheDocument()
  })
})
