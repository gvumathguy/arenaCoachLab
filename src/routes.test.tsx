import { screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'
import { renderApp } from './test/renderApp'

describe('routes', () => {
  it('unknown deck id falls back to the first deck', async () => {
    renderApp('/app/decks/nope')
    expect(await screen.findByRole('heading', { level: 1, name: /Ember Rush/ })).toBeInTheDocument()
  })
  it('Decks with no decks offers to connect the Arena log', async () => {
    const { createFakeServices } = await import('./core/services/appServices')
    const { InMemoryDeckRepository } = await import('./core/services/deckRepository')
    const svc = { ...createFakeServices(), decks: new InMemoryDeckRepository([], []) }
    renderApp('/app/decks', svc)
    expect(await screen.findByRole('heading', { level: 1, name: /No decks yet/ })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /Upload Player.log/ })).toBeInTheDocument()
  })
  it('coach route shows the selected deck', async () => {
    renderApp('/app/coach?deck=ember-rush')
    expect(await screen.findByRole('heading', { level: 1, name: /Ember Rush/ })).toBeInTheDocument()
  })
  it('theme toggle switches data-theme on <html>', async () => {
    renderApp('/app')
    const before = document.documentElement.dataset.theme ?? 'dark'
    await userEvent.click(await screen.findByRole('button', { name: /theme/i }))
    expect(document.documentElement.dataset.theme).not.toBe(before)
  })
})

it('a deck deleted in Arena is not shown at its old link', async () => {
  const { createFakeServices } = await import('./core/services/appServices')
  const svc = createFakeServices()
  svc.decks.importData?.({ decks: [], matches: [], deletedDeckIds: [] })
  const d = svc.decks.getDeck('ember-rush')!
  Object.assign(d, { source: 'arena', hidden: true, deletedInArena: true })
  renderApp('/app/decks/ember-rush', svc)
  expect(await screen.findByRole('heading', { level: 1 })).not.toHaveTextContent('Ember Rush')
})
