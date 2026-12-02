import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'
import { createFakeServices } from '../../core/services/appServices'
import { renderApp } from '../../test/renderApp'

describe('CoachPage', () => {
  it('arriving from a deck page links back to that deck', async () => {
    renderApp('/app/coach?deck=ember-rush&from=deck')
    expect(await screen.findByRole('heading', { level: 1, name: /ember rush/i })).toBeInTheDocument()
    expect(screen.queryByRole('link', { name: /back to the coach/i })).not.toBeInTheDocument()
    await userEvent.click(screen.getByRole('link', { name: /back to ember rush/i }))
    expect(await screen.findByRole('tab', { name: /ember rush/i })).toHaveAttribute('aria-selected', 'true')
  })

  it('a deck picked inside the Coach links back to the general chat, not the deck page', async () => {
    renderApp('/app/coach')
    expect(await screen.findByRole('heading', { level: 1, name: 'Ask the Coach' })).toBeInTheDocument()
    expect(screen.queryByRole('link', { name: /back to/i })).not.toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Ask about a deck' }))
    const list = await screen.findByRole('dialog', { name: 'Ask about a deck' })
    await userEvent.click(within(list).getByRole('button', { name: /tidal ward control/i }))
    expect(await screen.findByRole('heading', { level: 1, name: /tidal ward control/i })).toBeInTheDocument()
    expect(screen.queryByRole('link', { name: /back to tidal ward control/i })).not.toBeInTheDocument()
    await userEvent.click(screen.getByRole('link', { name: /back to the coach/i }))
    expect(await screen.findByRole('heading', { level: 1, name: 'Ask the Coach' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Ask about a deck' })).toBeInTheDocument()
  })

  it('a deck opened by link without the deck-page marker links back to the Coach', async () => {
    renderApp('/app/coach?deck=ember-rush')
    expect(await screen.findByRole('heading', { level: 1, name: /ember rush/i })).toBeInTheDocument()
    await userEvent.click(screen.getByRole('link', { name: /back to the coach/i }))
    expect(await screen.findByRole('heading', { level: 1, name: 'Ask the Coach' })).toBeInTheDocument()
  })

  it('keeps Send disabled for an empty or blank message', async () => {
    renderApp('/app/coach?deck=ember-rush')
    const send = await screen.findByRole('button', { name: /send/i })
    expect(send).toBeDisabled()
    await userEvent.type(screen.getByRole('textbox', { name: /message/i }), '   ')
    expect(send).toBeDisabled()
  })

  it('sends the question, shows the coach typing, then the answer', async () => {
    const services = createFakeServices({ stepMs: 0, delayMs: 60 })
    renderApp('/app/coach?deck=ember-rush', services)
    await userEvent.type(await screen.findByRole('textbox', { name: /message/i }), 'When should I mulligan?')
    await userEvent.click(screen.getByRole('button', { name: /send/i }))
    const log = screen.getByRole('log')
    expect(log).toHaveTextContent('When should I mulligan?')
    expect(await screen.findByText(/coach is typing/i)).toBeInTheDocument()
    expect(await screen.findByText(/mulligan any seven/i, undefined, { timeout: 2000 })).toBeInTheDocument()
    await waitFor(() => expect(screen.queryByText(/coach is typing/i)).not.toBeInTheDocument())
    expect(screen.getByRole('textbox', { name: /message/i })).toHaveValue('')
  })

  it('suggested questions send themselves', async () => {
    renderApp('/app/coach?deck=ember-rush')
    const suggestions = await screen.findAllByRole('button', { name: /\?$/ })
    expect(suggestions).toHaveLength(3)
    await userEvent.click(suggestions[0])
    expect(screen.getByRole('log')).toHaveTextContent(suggestions[0].textContent!)
  })

  it('asks without a deck, then picks one from the Decks page’s searchable list (only decks shown in Decks)', async () => {
    const services = createFakeServices({ stepMs: 0, delayMs: 0 })
    const all = services.decks.listDecks()
    const gone = all.find((d) => d.format !== 'Brawl')!
    services.decks.importData?.({ decks: [{ ...gone, id: 'gone-deck', name: 'Gone Deck', source: 'arena', hidden: true, deletedInArena: true }], matches: [] })
    renderApp('/app/coach', services)
    expect(await screen.findByRole('heading', { level: 1, name: 'Ask the Coach' })).toBeInTheDocument()
    await userEvent.type(screen.getByRole('textbox', { name: 'Message' }), 'How many lands should I run?')
    await userEvent.click(screen.getByRole('button', { name: 'Send' }))
    await waitFor(() => expect(screen.getAllByRole('listitem').length).toBeGreaterThan(1))
    await userEvent.click(screen.getByRole('button', { name: 'Ask about a deck' }))
    const list = await screen.findByRole('dialog', { name: 'Ask about a deck' })
    expect(within(list).getByRole('searchbox', { name: 'Search decks' })).toBeInTheDocument()
    expect(within(list).queryByRole('button', { name: /gone deck/i })).not.toBeInTheDocument()
    await userEvent.click(within(list).getByRole('button', { name: /tidal ward control/i }))
    expect(await screen.findByRole('heading', { level: 1, name: /tidal ward control/i })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /deck: tidal ward control/i })).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'No deck' }))
    expect(await screen.findByRole('heading', { level: 1, name: 'Ask the Coach' })).toBeInTheDocument()
  })
})
