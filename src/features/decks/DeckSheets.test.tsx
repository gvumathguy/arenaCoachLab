import { screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'
import { renderApp } from '../../test/renderApp'

describe('deck management', () => {
  it('creates a deck from a pasted list and opens it', async () => {
    const { services } = renderApp('/app/decks/ember-rush')
    await userEvent.click(await screen.findByRole('button', { name: 'New deck' }))
    const dlg = screen.getByRole('dialog', { name: 'New deck' })
    await userEvent.click(within(dlg).getByRole('button', { name: 'Create deck' }))
    expect(within(dlg).getByRole('alert')).toHaveTextContent(/name/)
    await userEvent.type(within(dlg).getByLabelText('Name'), 'Boros Plan')
    await userEvent.type(within(dlg).getByLabelText(/Deck list/), '4 Shock{enter}20 Mountain')
    await userEvent.click(within(dlg).getByRole('button', { name: 'Create deck' }))
    expect(await screen.findByRole('heading', { level: 1, name: 'Boros Plan' })).toBeInTheDocument()
    const d = services.decks.listDecks().find((x) => x.name === 'Boros Plan')!
    expect(d.source).toBe('manual')
    expect(d.cards.reduce((n, c) => n + c.count, 0)).toBe(24)
  })

  it('renames a deck and hides it from Decks; Settings tracks it again', async () => {
    const { services } = renderApp('/app/decks/ember-rush')
    await userEvent.click(await screen.findByRole('button', { name: 'Deck settings' }))
    const dlg = screen.getByRole('dialog', { name: 'Deck settings' })
    const name = within(dlg).getByLabelText('Name')
    await userEvent.clear(name)
    await userEvent.type(name, 'Ember Rush 2')
    await userEvent.click(within(dlg).getByRole('button', { name: 'Save' }))
    expect(await screen.findByRole('heading', { level: 1, name: 'Ember Rush 2' })).toBeInTheDocument()
    expect(services.decks.getDeck('ember-rush')?.renamed).toBe(true)

    await userEvent.click(screen.getByRole('button', { name: 'Deck settings' }))
    await userEvent.click(within(screen.getByRole('dialog', { name: 'Deck settings' })).getByRole('checkbox', { name: /Hide from Decks/ }))
    await userEvent.click(within(screen.getByRole('dialog', { name: 'Deck settings' })).getByRole('button', { name: 'Save' }))
    expect(services.decks.getDeck('ember-rush')?.hidden).toBe(true)
    expect(screen.queryByRole('tab', { name: /Ember Rush 2/ })).toBeNull()
  })

  it('deletes a deck after confirming', async () => {
    const { services } = renderApp('/app/decks/ember-rush')
    await userEvent.click(await screen.findByRole('button', { name: 'Deck settings' }))
    const dlg = screen.getByRole('dialog', { name: 'Deck settings' })
    await userEvent.click(within(dlg).getByRole('button', { name: 'Delete deck…' }))
    await userEvent.click(within(dlg).getByRole('button', { name: /Delete it and its games/ }))
    expect(services.decks.getDeck('ember-rush')).toBeUndefined()
    expect(services.decks.matchesFor('ember-rush')).toEqual([])
  })

  it('exports in Arena format', async () => {
    renderApp('/app/decks/ember-rush')
    await userEvent.click(await screen.findByRole('button', { name: 'Export' }))
    const text = screen.getByLabelText('Deck list in Arena format').textContent ?? ''
    expect(text.startsWith('Deck\n')).toBe(true)
    expect(screen.getByRole('button', { name: 'Copy for Arena' })).toBeInTheDocument()
  })
})
