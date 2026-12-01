import { screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'
import { renderApp } from '../../test/renderApp'

describe('Deck sub-tabs', () => {
  it.each([
    ['overview', /recent games/i],
    ['suggestions', /suggestions/i],
    ['sideboard', /sideboard plans/i],
    ['list', /decklist/i],
  ])('/app/decks/ember-rush/%s renders', async (tab, heading) => {
    renderApp(`/app/decks/ember-rush/${tab}`)
    expect(await screen.findByRole('heading', { level: 2, name: heading })).toBeInTheDocument()
  })

  it('switching deck keeps the sub-tab', async () => {
    renderApp('/app/decks/ember-rush/list')
    await userEvent.click(await screen.findByRole('tab', { name: /tidal ward/i }))
    expect(await screen.findByRole('heading', { level: 1, name: /tidal ward control/i })).toBeInTheDocument()
    expect(screen.getAllByRole('heading', { level: 2, name: /decklist/i }).length).toBeGreaterThan(0)
  })

  it('recent games open the match view', async () => {
    renderApp('/app/decks/ember-rush')
    const list = await screen.findByRole('list', { name: /recent games/i })
    await userEvent.click(within(list).getAllByRole('link')[0])
    expect(await screen.findByRole('heading', { level: 2, name: /match summary/i })).toBeInTheDocument()
  })
})
