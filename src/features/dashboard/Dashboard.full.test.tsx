import { screen, within } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { nextSteps } from '../../core/analysis/advice'
import { summary } from '../../core/analysis/summary'
import { FIXTURE_DECKS, FIXTURE_MATCHES } from '../../core/fixtures'
import { renderApp } from '../../test/renderApp'

const s = summary(FIXTURE_MATCHES)

describe('Dashboard (full)', () => {
  it('has the ten-tile stat grid', async () => {
    renderApp('/app')
    const grid = await screen.findByRole('list', { name: /key numbers/i })
    const names = within(grid).getAllByRole('listitem').map((li) => li.querySelector('.kpi__lbl')!.textContent)
    expect(names).toEqual(['Matches', 'Match win rate', 'Best deck', 'Streak', 'Last 10', 'Average game', 'Mulligans', 'Screw / flood', 'Play / draw', 'Most faced'])
    expect(within(grid).getByText(`${s.matches}`)).toBeInTheDocument()
  })
  it('shows next steps from the analysis', async () => {
    renderApp('/app')
    const steps = nextSteps(FIXTURE_MATCHES, FIXTURE_DECKS)
    for (const st of steps) expect(await screen.findByText(st.title)).toBeInTheDocument()
  })
  it('links each game tile to its Analysis tab', async () => {
    renderApp('/app')
    const tiles = within(await screen.findByRole('main')).getByRole('list', { name: /your games/i })
    const hrefs = within(tiles).getAllByRole('link').map((a) => a.getAttribute('href'))
    expect(hrefs).toEqual(['/app/analysis/matchups', '/app/analysis/hands', '/app/analysis/cards', '/app/analysis/games', '/app/analysis/sideboard'])
  })
  it('shows deck health for a chosen deck', async () => {
    renderApp('/app')
    expect(await screen.findByRole('heading', { name: /deck health/i })).toBeInTheDocument()
    expect(screen.getByRole('group', { name: /deck health deck/i })).toBeInTheDocument()
  })
})
