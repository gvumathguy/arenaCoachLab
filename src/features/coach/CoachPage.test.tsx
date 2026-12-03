import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'
import { createFakeServices } from '../../core/services/appServices'
import { renderApp } from '../../test/renderApp'
import { playerServices } from '../../test/playerServices'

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

  it('starter questions, grouped by topic, send themselves', async () => {
    renderApp('/app/coach?deck=ember-rush')
    const mull = await screen.findByRole('region', { name: 'Mulligans and mana' })
    const side = screen.getByRole('region', { name: 'Sideboarding' })
    expect(within(mull).getAllByRole('button')).toHaveLength(2)
    expect(within(side).getAllByRole('button')).toHaveLength(2)
    const first = within(mull).getByRole('button', { name: 'When should I mulligan?' })
    await userEvent.click(first)
    expect(screen.getByRole('log')).toHaveTextContent('When should I mulligan?')
    // Once the chat has started, the starters give way to the conversation.
    expect(screen.queryByRole('region', { name: 'Sideboarding' })).not.toBeInTheDocument()
  })

  it('starts from the player’s own matchups only when they pass the highlight rule', async () => {
    renderApp('/app/coach')
    const own = await screen.findByRole('region', { name: 'From your games' })
    const qs = within(own).getAllByRole('button')
    expect(qs.length).toBeGreaterThanOrEqual(1)
    expect(qs.length).toBeLessThanOrEqual(2)
    // The weak one says so in words, with its sample.
    const weak = qs.find((b) => /^Why do I lose to/.test(b.textContent ?? ''))
    if (weak) expect(weak).toHaveTextContent(/Needs work · \d+% over \d+ games/)
    // The strip says what the Coach is looking at.
    const strip = screen.getByRole('group', { name: 'What the Coach can see' })
    expect(strip).toHaveTextContent(/Looking at/)
    expect(strip).toHaveTextContent(/All your games/)
    expect(strip).toHaveTextContent(/\d+ games/)
    expect(strip).toHaveTextContent(/last match/)
  })

  it('leaves “From your games” out with no games', async () => {
    const services = playerServices({ decks: [], matches: [] })
    services.decks.setSource('player')
    renderApp('/app/coach', services)
    expect(services.decks.allMatches()).toHaveLength(0)
    expect(await screen.findByRole('region', { name: 'Mulligans and mana' })).toBeInTheDocument()
    expect(screen.queryByRole('region', { name: 'From your games' })).not.toBeInTheDocument()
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
    // The strip's first pill becomes the deck, with a remove button; the picker offers another deck.
    const strip = screen.getByRole('group', { name: 'What the Coach can see' })
    expect(strip).toHaveTextContent(/Tidal Ward Control/)
    expect(within(strip).getByRole('button', { name: 'Change deck' })).toBeInTheDocument()
    await userEvent.click(within(strip).getByRole('button', { name: 'No deck' }))
    expect(await screen.findByRole('heading', { level: 1, name: 'Ask the Coach' })).toBeInTheDocument()
  })
})
