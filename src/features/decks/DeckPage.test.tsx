import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it } from 'vitest'
import { FIXTURE_DECKS } from '../../core/fixtures'
import { renderApp } from '../../test/renderApp'
import { createFakeServices } from '../../core/services/appServices'
import { formatCounts } from './deckPicker'

const PICKABLE = FIXTURE_DECKS.filter((d) => d.format !== 'Brawl')

const realMatchMedia = window.matchMedia
function phone() {
  window.matchMedia = (q: string) => ({ matches: q.includes('max-width'), media: q, onchange: null, addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {}, dispatchEvent: () => false }) as MediaQueryList
}
afterEach(() => { window.matchMedia = realMatchMedia })

describe('DeckPage', () => {
  it('shows a tab per deck with the current one selected', async () => {
    renderApp('/app/decks/ember-rush')
    const tabs = await screen.findAllByRole('tab')
    // Brawl decks live in the Brawl section, as in the real app.
    expect(tabs).toHaveLength(FIXTURE_DECKS.filter((d) => d.format !== 'Brawl').length)
    expect(screen.getByRole('tab', { name: /ember rush/i })).toHaveAttribute('aria-selected', 'true')
    expect(screen.getByRole('tab', { name: /tidal ward/i })).toHaveAttribute('aria-selected', 'false')
  })

  it('clicking another tab switches the deck', async () => {
    renderApp('/app/decks/ember-rush')
    await userEvent.click(await screen.findByRole('tab', { name: /tidal ward/i }))
    expect(await screen.findByRole('heading', { level: 1, name: /tidal ward control/i })).toBeInTheDocument()
    expect(screen.getByRole('tab', { name: /tidal ward/i })).toHaveAttribute('aria-selected', 'true')
  })

  it('arrow keys move between tabs', async () => {
    renderApp('/app/decks/ember-rush')
    const first = await screen.findByRole('tab', { name: /ember rush/i })
    first.focus()
    await userEvent.keyboard('{ArrowRight}')
    expect(await screen.findByRole('heading', { level: 1, name: /tidal ward control/i })).toBeInTheDocument()
    await userEvent.keyboard('{ArrowLeft}')
    expect(await screen.findByRole('heading', { level: 1, name: /ember rush/i })).toBeInTheDocument()
  })

  it('shows the record and win rate', async () => {
    renderApp('/app/decks/ember-rush')
    expect(await screen.findByTestId('deck-record')).toHaveTextContent('10–6')
    expect(screen.getByTestId('deck-rate')).toHaveTextContent('63%')
  })

  it('"Ask the coach about this deck" opens the coach for it', async () => {
    renderApp('/app/decks/ember-rush')
    await userEvent.click(await screen.findByRole('link', { name: /ask the coach about this deck/i }))
    expect(await screen.findByRole('heading', { level: 1, name: /ember rush/i })).toBeInTheDocument()
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent(/coach/i)
    await userEvent.click(screen.getByRole('link', { name: /back to ember rush/i }))
    expect(await screen.findByRole('link', { name: /ask the coach about this deck/i })).toBeInTheDocument()
  })

  it('"Analysis for this deck" opens Analysis filtered to that deck', async () => {
    sessionStorage.clear()
    renderApp('/app/decks/ember-rush', createFakeServices({ stepMs: 0, delayMs: 0, pro: true }))
    await userEvent.click(await screen.findByRole('link', { name: /analysis for this deck/i }))
    const filters = await screen.findByRole('group', { name: 'Filters' })
    expect(within(filters).getByLabelText(/deck/i)).toHaveValue('ember-rush')
  })

  it('the tab strip scrolls sideways instead of overflowing the page', async () => {
    renderApp('/app/decks/ember-rush')
    expect(await screen.findByRole('tablist')).toHaveClass('deck-tabs')
  })

  it('shows format chips with counts', async () => {
    renderApp('/app/decks/ember-rush')
    const chips = within(await screen.findByRole('group', { name: 'Formats' })).getAllByRole('button')
    expect(chips.map((c) => c.textContent)).toEqual([`All${PICKABLE.length}`, ...formatCounts(PICKABLE).map((c) => `${c.format}${c.count}`)])
    expect(chips[0]).toHaveAttribute('aria-pressed', 'true')
  })

  it('picking a format shows only its decks and opens its first deck', async () => {
    renderApp('/app/decks/ember-rush')
    const chips = await screen.findByRole('group', { name: 'Formats' })
    await userEvent.click(within(chips).getByRole('button', { name: /^Historic/ }))
    const historic = PICKABLE.filter((d) => d.format === 'Historic')
    const tabs = screen.getAllByRole('tab')
    expect(tabs.map((t) => t.textContent)).toEqual(historic.map((d) => d.name))
    expect(tabs[0]).toHaveAttribute('aria-selected', 'true')
    expect(within(chips).getByRole('button', { name: /^Historic/ })).toHaveAttribute('aria-pressed', 'true')
  })

  it('a deep link keeps its deck even when fmt names another format', async () => {
    renderApp('/app/decks/prism-court?fmt=Standard')
    expect(await screen.findByRole('tab', { name: /prism court/i })).toHaveAttribute('aria-selected', 'true')
    expect(within(screen.getByRole('group', { name: 'Formats' })).getByRole('button', { name: /^Historic/ })).toHaveAttribute('aria-pressed', 'true')
  })

  it('hides the scroll arrows when every deck fits', async () => {
    renderApp('/app/decks/ember-rush')
    await screen.findByRole('tablist')
    expect(screen.queryByRole('button', { name: /scroll decks/i })).toBeNull()
  })

  it('All decks finds a deck by name', async () => {
    renderApp('/app/decks/ember-rush')
    await userEvent.click(await screen.findByRole('button', { name: 'All decks' }))
    const dialog = await screen.findByRole('dialog', { name: 'All decks' })
    await userEvent.type(within(dialog).getByRole('searchbox', { name: 'Search decks' }), 'tidal')
    const hits = within(dialog).getAllByRole('button', { name: /tidal/i })
    expect(hits).toHaveLength(1)
    await userEvent.click(hits[0])
    expect(await screen.findByRole('tab', { name: /tidal ward/i })).toHaveAttribute('aria-selected', 'true')
    expect(within(screen.getByRole('group', { name: 'Formats' })).getByRole('button', { name: /^Pioneer/ })).toHaveAttribute('aria-pressed', 'true')
    await waitFor(() => expect(screen.queryByRole('dialog', { name: 'All decks' })).toBeNull())
  })

  it('All decks says when nothing matches', async () => {
    renderApp('/app/decks/ember-rush')
    await userEvent.click(await screen.findByRole('button', { name: 'All decks' }))
    await userEvent.type(await screen.findByRole('searchbox', { name: 'Search decks' }), 'zzz')
    expect(screen.getByText('No decks match “zzz”')).toBeInTheDocument()
  })

  it('Escape closes All decks and returns focus', async () => {
    renderApp('/app/decks/ember-rush')
    const trigger = await screen.findByRole('button', { name: 'All decks' })
    await userEvent.click(trigger)
    expect(await screen.findByRole('searchbox', { name: 'Search decks' })).toHaveFocus()
    await userEvent.keyboard('{Escape}')
    await waitFor(() => expect(screen.queryByRole('dialog', { name: 'All decks' })).toBeNull())
    expect(trigger).toHaveFocus()
  })

  it('phones get a deck switcher instead of tabs', async () => {
    phone()
    renderApp('/app/decks/ember-rush')
    const switcher = await screen.findByRole('button', { name: /ember rush/i })
    expect(screen.queryByRole('tablist')).toBeNull()
    await userEvent.click(switcher)
    expect(await screen.findByRole('dialog', { name: 'All decks' })).toBeInTheDocument()
  })
})
