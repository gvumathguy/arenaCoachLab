import { screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'
import { renderApp } from '../../test/renderApp'
import { InMemoryDeckRepository } from '../../core/services/deckRepository'
import type { Deck } from '../../core/models'

describe('decks come only from Arena', () => {
  it('offers no way to add, edit, hide or delete a deck', async () => {
    renderApp('/app/decks/ember-rush')
    expect(await screen.findByRole('heading', { level: 1, name: 'Ember Rush' })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /new deck/i })).toBeNull()
    expect(screen.queryByRole('button', { name: /deck settings/i })).toBeNull()
    expect(screen.queryByRole('button', { name: /delete/i })).toBeNull()
  })

  it('Settings has no hidden-decks editor', async () => {
    renderApp('/app/settings')
    expect(await screen.findByRole('heading', { level: 1, name: 'Settings' })).toBeInTheDocument()
    expect(screen.queryByRole('heading', { name: /hidden decks/i })).toBeNull()
  })

  it('a Sync takes the deck as Arena has it now: name, format and list, with the change recorded', () => {
    const before: Deck = { id: 'a', name: 'Old Name', format: 'Standard', colors: ['R'], source: 'arena', cards: [{ name: 'Shock', count: 4, colors: ['R'], type: 'spell' }] }
    const repo = new InMemoryDeckRepository([before], [])
    repo.importData({ decks: [{ ...before, name: 'New Name', format: 'Pioneer', cards: [{ name: 'Shock', count: 3, colors: ['R'], type: 'spell' }, { name: 'Play with Fire', count: 1, colors: ['R'], type: 'spell' }] }], matches: [] })
    const d = repo.getDeck('a')!
    expect(d).toMatchObject({ name: 'New Name', format: 'Pioneer' })
    expect(d.history?.[0]).toMatchObject({ added: [{ name: 'Play with Fire', count: 1 }], removed: [{ name: 'Shock', count: 1 }] })
  })

  it('exports in Arena format', async () => {
    renderApp('/app/decks/ember-rush')
    await userEvent.click(await screen.findByRole('button', { name: 'Export' }))
    expect((screen.getByLabelText('Deck list in Arena format').textContent ?? '').startsWith('Deck\n')).toBe(true)
  })
})
