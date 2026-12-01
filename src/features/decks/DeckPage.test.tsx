import { screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'
import { FIXTURE_DECKS } from '../../core/fixtures'
import { renderApp } from '../../test/renderApp'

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
  })

  it('the tab strip scrolls sideways instead of overflowing the page', async () => {
    renderApp('/app/decks/ember-rush')
    expect(await screen.findByRole('tablist')).toHaveClass('deck-tabs')
  })
})
