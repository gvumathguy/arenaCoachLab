import { screen, within } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { nextSteps } from '../../core/analysis/advice'
import { summary } from '../../core/analysis/summary'
import { FIXTURE_DECKS, FIXTURE_MATCHES } from '../../core/fixtures'
import { renderApp } from '../../test/renderApp'
import { labelOpponents } from '../../core/analysis/archetypes'
import { DEMO_ARCHETYPES } from '../../core/data/opponents'

const s = summary(FIXTURE_MATCHES)

describe('Dashboard (full)', () => {
  it('keeps the account-wide numbers; format detail moved to each format’s page', async () => {
    renderApp('/app')
    const grid = await screen.findByRole('list', { name: /key numbers/i })
    const names = within(grid).getAllByRole('listitem').map((li) => li.querySelector('.kpi__lbl')!.textContent)
    expect(names).toEqual(['Matches', 'Match win rate', 'Best deck', 'Streak', 'Last 10', 'Average game'])
    expect(within(grid).getByText(`${s.matches}`)).toBeInTheDocument()
    const formats = screen.getByRole('list', { name: 'Your formats' })
    expect(within(formats).getByRole('link', { name: /Pioneer/ })).toHaveAttribute('href', '/app/constructed/Pioneer?period=all&bo=all')
    expect(within(formats).getByRole('link', { name: /Limited/ })).toHaveAttribute('href', '/app/limited?period=all&bo=all')
  })
  it('shows next steps from the analysis', async () => {
    renderApp('/app')
    // The dashboard reads games with opponents named by archetype (the fake list is the demo's).
    const named = labelOpponents(FIXTURE_MATCHES, DEMO_ARCHETYPES, (g) => g.format ?? FIXTURE_DECKS.find((d) => d.id === g.deckId)?.format)
    const steps = nextSteps(named, FIXTURE_DECKS)
    for (const st of steps) expect(await screen.findByText(st.title)).toBeInTheDocument()
  })
  it('links each game tile to its Analysis tab', async () => {
    renderApp('/app')
    const tiles = within(await screen.findByRole('main')).getByRole('list', { name: /your games/i })
    const hrefs = within(tiles).getAllByRole('link').map((a) => a.getAttribute('href'))
    expect(hrefs).toEqual(['matchups', 'hands', 'cards', 'games', 'sideboard'].map((t) => `/app/analysis/${t}?period=all&bo=all`))
  })
  it('shows deck health for a chosen deck', async () => {
    renderApp('/app')
    expect(await screen.findByRole('heading', { name: /deck health/i })).toBeInTheDocument()
    expect(screen.getByRole('group', { name: /deck health deck/i })).toBeInTheDocument()
  })
})
