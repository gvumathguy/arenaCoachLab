import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useEffect } from 'react'
import { MemoryRouter, useLocation } from 'react-router'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { applyFilter, DEFAULT_FILTER } from '../../core/analysis/filters'
import { FIXTURE_DECKS, FIXTURE_MATCHES } from '../../core/fixtures'
import { renderApp } from '../../test/renderApp'
import { AppRoutes } from '../../routes'
import { createFakeServices, ServicesProvider } from '../../core/services/appServices'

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
    await userEvent.click(await screen.findByRole('button', { name: 'Bo3' }))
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

  it('tables have column headers', async () => {
    renderApp('/app/analysis/matchups', pro())
    const t = await screen.findByRole('table', { name: /matchups/i })
    expect(within(t).getAllByRole('columnheader').length).toBeGreaterThan(3)
  })
})

describe('filters last for the session', () => {
  afterEach(() => vi.restoreAllMocks())

  const heading = (f: Partial<typeof DEFAULT_FILTER>) => ({ level: 1, name: `${count({ ...DEFAULT_FILTER, ...f })} games` })
  const fmtSelect = () => within(screen.getByRole('main')).getByLabelText(/format/i)
  const periodSelect = () => within(screen.getByRole('main')).getByLabelText(/period/i)
  const sections = () => screen.getByRole('navigation', { name: /sections/i })

  async function chooseFilters() {
    await userEvent.click(await screen.findByRole('button', { name: 'Bo3' }))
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
    expect(screen.getByRole('button', { name: 'Bo3' })).toHaveAttribute('aria-pressed', 'true')
    expect(fmtSelect()).toHaveValue('Historic')
    expect(periodSelect()).toHaveValue('90d')
    // Back on Analysis, the restored filter is in the URL again, so the view can be shared.
    await waitFor(() => expect(at.pathname).toBe('/app/analysis'))
    expect(new URLSearchParams(at.search).toString()).toBe('bo=Bo3&period=90d&format=Historic')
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
    await userEvent.click(await screen.findByRole('button', { name: 'Bo3' }))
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
