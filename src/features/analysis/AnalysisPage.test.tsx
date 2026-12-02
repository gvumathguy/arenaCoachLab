import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useEffect } from 'react'
import { MemoryRouter, useLocation } from 'react-router'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { applyFilter, DEFAULT_FILTER } from '../../core/analysis/filters'
import { FIXTURE_COMMANDERS, FIXTURE_DECKS, FIXTURE_MATCHES, FIXTURE_RANKS, FIXTURE_RUNS } from '../../core/fixtures'
import { renderApp } from '../../test/renderApp'
import { AppRoutes } from '../../routes'
import { createFakeServices, ServicesProvider } from '../../core/services/appServices'
import { InMemoryDeckRepository } from '../../core/services/deckRepository'

const pro = () => createFakeServices({ stepMs: 0, delayMs: 0, pro: true })

const count = (f = DEFAULT_FILTER) => applyFilter(FIXTURE_MATCHES, f, FIXTURE_DECKS).length

describe('AnalysisPage', () => {
  it('shows the games count and switches tabs by URL', async () => {
    renderApp('/app/analysis', pro())
    expect(await screen.findByRole('heading', { level: 1, name: `${count()} games` })).toBeInTheDocument()
    await userEvent.click(screen.getByRole('tab', { name: 'Matchups' }))
    expect(await screen.findByRole('heading', { level: 2, name: /decks you face/i })).toBeInTheDocument()
    expect(screen.getByRole('tab', { name: 'Matchups' })).toHaveAttribute('aria-selected', 'true')
  })

  it.each([
    ['overview', /at a glance/i],
    ['matchups', /decks you face/i],
    ['hands', /opening hands/i],
    ['cards', /cards you draw/i],
    ['games', /every game/i],
    ['sideboard', /did sideboarding help/i],
  ])('%s tab renders', async (tab, heading) => {
    renderApp(`/app/analysis/${tab}`, pro())
    expect(await screen.findByRole('heading', { level: 2, name: heading })).toBeInTheDocument()
  })

  it('filters update the count', async () => {
    renderApp('/app/analysis', pro())
    await userEvent.click(await screen.findByRole('button', { name: 'Best of 3' }))
    expect(await screen.findByRole('heading', { level: 1, name: `${count({ ...DEFAULT_FILTER, bo: 'Bo3' })} games` })).toBeInTheDocument()
    await userEvent.selectOptions(within(screen.getByRole('main')).getByLabelText(/format/i), 'Historic')
    expect(await screen.findByRole('heading', { level: 1, name: `${count({ ...DEFAULT_FILTER, bo: 'Bo3', format: 'Historic' })} games` })).toBeInTheDocument()
  })

  it.each(['overview', 'matchups', 'hands', 'cards', 'games', 'sideboard'])('%s shows an empty state when nothing matches', async (tab) => {
    renderApp(`/app/analysis/${tab}?bo=Bo3&deck=clockwork`, pro())
    expect(await screen.findByText(/no games match these filters/i)).toBeInTheDocument()
    expect(document.body.innerHTML).not.toMatch(/NaN|Infinity/)
  })

  it('game rows open the match', async () => {
    renderApp('/app/analysis/games?deck=ember-rush', pro())
    const table = await screen.findByRole('table', { name: /every game/i })
    const first = within(table).getAllByRole('link')[0]
    expect(first.getAttribute('href')).toMatch(/^\/app\/matches\//)
  })

  it('each game row has one link to its match and game, reachable by keyboard', async () => {
    renderApp('/app/analysis/games', pro())
    const table = await screen.findByRole('table', { name: /every game/i })
    const rows = within(table).getAllByRole('row').slice(1)
    for (const r of rows) expect(within(r).getAllByRole('link')).toHaveLength(1)
    const firstLink = within(rows[0]).getByRole('link')
    firstLink.focus()
    expect(firstLink).toHaveFocus()
    expect(rows[0]).toHaveClass('a-rowlink')
  })

  it('clicking a game row opens that match with that game selected', async () => {
    const g2 = FIXTURE_MATCHES.find((m) => m.bo === 'Bo3' && m.gameNo === 2)!
    renderApp(`/app/analysis/games?deck=${g2.deckId}&bo=Bo3`, pro())
    const table = await screen.findByRole('table', { name: /every game/i })
    const link = within(table).getAllByRole('link').find((a) => a.getAttribute('href') === `/app/matches/${g2.matchId}?game=2`)!
    expect(link).toBeTruthy()
    await userEvent.click(link)
    const tab = await screen.findByRole('tab', { name: /game 2/i })
    expect(tab).toHaveAttribute('aria-selected', 'true')
  })

  it('a drawn game reads Draw with the neutral style, not Loss', async () => {
    const drawn = { id: 'draw-a', matchId: 'draw-a', deckId: FIXTURE_DECKS[0].id, playedAt: '2099-01-01T00:00:00Z', won: false, draw: true, opponentColors: [], onPlay: true, turns: 0, bo: 'Bo1' as const, opponentArchetype: 'Stalemate Control' }
    const decks = new InMemoryDeckRepository(FIXTURE_DECKS, [...FIXTURE_MATCHES, drawn], { runs: FIXTURE_RUNS, commanders: FIXTURE_COMMANDERS, ranks: FIXTURE_RANKS })
    renderApp('/app/analysis/games', { ...pro(), decks })
    const table = await screen.findByRole('table', { name: /every game/i })
    const row = within(table).getAllByRole('row')[1]
    expect(row).toHaveTextContent('Stalemate Control')
    const badge = within(row).getByText('Draw')
    expect(badge).toHaveClass('res--d')
    expect(row).not.toHaveTextContent('Loss')
  })

  it('tables have column headers', async () => {
    renderApp('/app/analysis/matchups', pro())
    const t = await screen.findByRole('table', { name: /matchups/i })
    expect(within(t).getAllByRole('columnheader').length).toBeGreaterThan(3)
  })

  it('names opponents by MTGTop8 archetype where their cards match, and credits MTGTop8', async () => {
    renderApp('/app/analysis/matchups?format=Pioneer', pro())
    const t = await screen.findByRole('table', { name: /matchups/i })
    expect(within(t).getAllByText('The Rock (Golgari Control)').length).toBeGreaterThan(0)
    // Under the archetype name, smaller: the generic deck type.
    const rock = within(t).getAllByText('The Rock (Golgari Control)')[0]
    expect(rock.parentElement).toHaveTextContent('Green-Black Midrange')
    const credit = screen.getByRole('link', { name: 'MTGTop8' })
    expect(credit).toHaveAttribute('href', 'https://mtgtop8.com/index')
    expect(credit.closest('p')).toHaveTextContent('Archetype names from MTGTop8')
  })

  it('Limited opponents keep their color names', async () => {
    renderApp('/app/analysis/matchups?format=Limited', pro())
    const t = await screen.findByRole('table', { name: /matchups/i })
    const names = within(t).getAllByRole('row').slice(1).map((r) => within(r).getAllByRole('cell')[0].textContent)
    expect(names.length).toBeGreaterThan(0)
    for (const n of names) expect(n).toMatch(/^(Mono-\w+|\w+-\w+) \w+$/)
    expect(t.querySelector('.opp-name__type')).toBeNull()
  })
})

describe('filters last for the session', () => {
  afterEach(() => vi.restoreAllMocks())

  const heading = (f: Partial<typeof DEFAULT_FILTER>) => ({ level: 1, name: `${count({ ...DEFAULT_FILTER, ...f })} games` })
  const fmtSelect = () => within(screen.getByRole('main')).getByLabelText(/format/i)
  const periodSelect = () => within(screen.getByRole('main')).getByLabelText(/period/i)
  const sections = () => screen.getByRole('navigation', { name: /sections/i })

  async function chooseFilters() {
    await userEvent.click(await screen.findByRole('button', { name: 'Best of 3' }))
    await userEvent.selectOptions(fmtSelect(), 'Historic')
    await userEvent.selectOptions(periodSelect(), '90d')
  }

  /** renderApp plus a probe that records the router's current location. */
  function renderWithLocation(path: string, services = pro()) {
    const seen = { pathname: '', search: '' }
    function Probe() {
      const loc = useLocation()
      useEffect(() => { seen.pathname = loc.pathname; seen.search = loc.search }, [loc])
      return null
    }
    render(
      <ServicesProvider services={services}>
        <MemoryRouter initialEntries={[path]}>
          <AppRoutes />
          <Probe />
        </MemoryRouter>
      </ServicesProvider>,
    )
    return seen
  }

  it('keeps the chosen filters after going to Ladders and back', async () => {
    const at = renderWithLocation('/app/analysis')
    await chooseFilters()
    await userEvent.click(within(sections()).getByRole('link', { name: /ladders/i }))
    expect(await screen.findByRole('heading', { level: 1, name: /ladders/i })).toBeInTheDocument()
    // Analysis has really unmounted (not just mid-exit), so coming back is a fresh mount.
    await waitFor(() => expect(screen.queryByRole('group', { name: 'Filters' })).toBeNull())
    // The filter stays with Analysis; it doesn't follow the player onto Ladders' URL.
    expect(at).toEqual({ pathname: '/app/ladders', search: '' })
    await userEvent.click(within(sections()).getByRole('link', { name: /analysis/i }))
    expect(await screen.findByRole('heading', heading({ bo: 'Bo3', format: 'Historic', period: '90d' }))).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Best of 3' })).toHaveAttribute('aria-pressed', 'true')
    expect(fmtSelect()).toHaveValue('Historic')
    expect(periodSelect()).toHaveValue('90d')
    // Back on Analysis, the restored filter is in the URL again, so the view can be shared.
    await waitFor(() => expect(at.pathname).toBe('/app/analysis'))
    expect(new URLSearchParams(at.search).toString()).toBe('bo=Bo3&period=90d&format=Historic')
  })

  it('going back to All formats after choosing one sticks', async () => {
    sessionStorage.clear()
    const at = renderWithLocation('/app/analysis')
    await screen.findByRole('group', { name: 'Filters' })
    await userEvent.selectOptions(fmtSelect(), 'Pioneer')
    expect(fmtSelect()).toHaveValue('Pioneer')
    await userEvent.selectOptions(fmtSelect(), 'all')
    expect(fmtSelect()).toHaveValue('all')
    expect(await screen.findByRole('heading', heading({}))).toBeInTheDocument()
    await waitFor(() => expect(at.search).toBe(''))
  })

  it('Clear filters goes back to the defaults and is off when nothing is set', async () => {
    sessionStorage.clear()
    const at = renderWithLocation('/app/analysis')
    const reset = await screen.findByRole('button', { name: 'Clear filters' })
    expect(reset).toBeDisabled()
    await chooseFilters()
    expect(reset).toBeEnabled()
    await userEvent.click(reset)
    expect(await screen.findByRole('heading', heading({}))).toBeInTheDocument()
    expect(fmtSelect()).toHaveValue('all')
    expect(screen.getByRole('button', { name: 'All' })).toHaveAttribute('aria-pressed', 'true')
    expect(reset).toBeDisabled()
    await waitFor(() => expect(at.search).toBe(''))
    expect(JSON.parse(sessionStorage.getItem('acl-analysis-filter')!)).toBe('')
  })

  it('a saved deck that no longer exists falls back to all decks', async () => {
    sessionStorage.setItem('acl-analysis-filter', JSON.stringify('bo=Bo3&deck=deleted-in-arena'))
    const at = renderWithLocation('/app/analysis')
    expect(await screen.findByRole('heading', heading({ bo: 'Bo3' }))).toBeInTheDocument()
    expect(within(screen.getByRole('main')).getByLabelText(/deck/i)).toHaveValue('all')
    await waitFor(() => expect(at.search).toBe('?bo=Bo3'))
    expect(JSON.parse(sessionStorage.getItem('acl-analysis-filter')!)).toBe('bo=Bo3')
  })

  it('a link to a deck that does not exist shows all decks', async () => {
    const at = renderWithLocation('/app/analysis?bo=Bo1&deck=nope')
    expect(await screen.findByRole('heading', heading({ bo: 'Bo1' }))).toBeInTheDocument()
    expect(within(screen.getByRole('main')).getByLabelText(/deck/i)).toHaveValue('all')
    await waitFor(() => expect(at.search).toBe('?bo=Bo1'))
  })

  it('a fresh session (nothing saved) starts at the defaults', async () => {
    const first = renderApp('/app/analysis', pro())
    await chooseFilters()
    first.unmount()
    sessionStorage.clear()
    renderApp('/app/analysis', pro())
    expect(await screen.findByRole('heading', heading({}))).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'All' })).toHaveAttribute('aria-pressed', 'true')
    expect(fmtSelect()).toHaveValue('all')
  })

  it('a link with its own filters wins over the saved ones', async () => {
    const first = renderApp('/app/analysis', pro())
    await chooseFilters()
    first.unmount()
    renderApp('/app/analysis?bo=Bo1', pro())
    expect(await screen.findByRole('heading', heading({ bo: 'Bo1' }))).toBeInTheDocument()
    expect(fmtSelect()).toHaveValue('all')
  })

  it('still filters when storage throws', async () => {
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => { throw new Error('denied') })
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => { throw new Error('denied') })
    renderApp('/app/analysis', pro())
    await userEvent.click(await screen.findByRole('button', { name: 'Best of 3' }))
    expect(await screen.findByRole('heading', heading({ bo: 'Bo3' }))).toBeInTheDocument()
  })
})

describe('free plan', () => {
  it('Overview and Games are open; the deeper tabs show what Pro adds', async () => {
    renderApp('/app/analysis/cards')
    expect(await screen.findByTestId('pro-lock')).toHaveTextContent('Cards is part of Pro')
    expect(screen.getByRole('tab', { name: /Matchups/ })).toHaveTextContent('Pro')
    expect(screen.getByRole('tab', { name: 'Overview' })).not.toHaveTextContent('Pro')
  })
})
