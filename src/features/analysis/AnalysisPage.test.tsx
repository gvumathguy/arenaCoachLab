import { screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'
import { applyFilter, DEFAULT_FILTER } from '../../core/analysis/filters'
import { FIXTURE_DECKS, FIXTURE_MATCHES } from '../../core/fixtures'
import { renderApp } from '../../test/renderApp'
import { createFakeServices } from '../../core/services/appServices'

const pro = () => createFakeServices({ stepMs: 0, delayMs: 0, pro: true })

const count = (f = DEFAULT_FILTER) => applyFilter(FIXTURE_MATCHES, f, FIXTURE_DECKS).length

describe('AnalysisPage', () => {
  it('shows the games count and switches tabs by URL', async () => {
    renderApp('/app/analysis', pro())
    expect(await screen.findByRole('heading', { level: 1, name: `${count()} games` })).toBeInTheDocument()
    await userEvent.click(screen.getByRole('tab', { name: 'Matchups' }))
    expect(await screen.findByRole('heading', { level: 2, name: /decks you face/i })).toBeInTheDocument()
    expect(screen.getByRole('tab', { name: 'Matchups' })).toHaveAttribute('aria-selected', 'true')
  })

  it.each([
    ['overview', /at a glance/i],
    ['matchups', /decks you face/i],
    ['hands', /opening hands/i],
    ['cards', /cards you draw/i],
    ['games', /every game/i],
    ['sideboard', /did sideboarding help/i],
  ])('%s tab renders', async (tab, heading) => {
    renderApp(`/app/analysis/${tab}`, pro())
    expect(await screen.findByRole('heading', { level: 2, name: heading })).toBeInTheDocument()
  })

  it('filters update the count', async () => {
    renderApp('/app/analysis', pro())
    await userEvent.click(await screen.findByRole('button', { name: 'Bo3' }))
    expect(await screen.findByRole('heading', { level: 1, name: `${count({ ...DEFAULT_FILTER, bo: 'Bo3' })} games` })).toBeInTheDocument()
    await userEvent.selectOptions(within(screen.getByRole('main')).getByLabelText(/format/i), 'Historic')
    expect(await screen.findByRole('heading', { level: 1, name: `${count({ ...DEFAULT_FILTER, bo: 'Bo3', format: 'Historic' })} games` })).toBeInTheDocument()
  })

  it.each(['overview', 'matchups', 'hands', 'cards', 'games', 'sideboard'])('%s shows an empty state when nothing matches', async (tab) => {
    renderApp(`/app/analysis/${tab}?bo=Bo3&deck=clockwork`, pro())
    expect(await screen.findByText(/no games match these filters/i)).toBeInTheDocument()
    expect(document.body.innerHTML).not.toMatch(/NaN|Infinity/)
  })

  it('game rows open the match', async () => {
    renderApp('/app/analysis/games?deck=ember-rush', pro())
    const table = await screen.findByRole('table', { name: /every game/i })
    const first = within(table).getAllByRole('link')[0]
    expect(first.getAttribute('href')).toMatch(/^\/app\/matches\//)
  })

  it('tables have column headers', async () => {
    renderApp('/app/analysis/matchups', pro())
    const t = await screen.findByRole('table', { name: /matchups/i })
    expect(within(t).getAllByRole('columnheader').length).toBeGreaterThan(3)
  })
})

describe('free plan', () => {
  it('Overview and Games are open; the deeper tabs show what Pro adds', async () => {
    renderApp('/app/analysis/cards')
    expect(await screen.findByTestId('pro-lock')).toHaveTextContent('Cards is part of Pro')
    expect(screen.getByRole('tab', { name: /Matchups/ })).toHaveTextContent('Pro')
    expect(screen.getByRole('tab', { name: 'Overview' })).not.toHaveTextContent('Pro')
  })
})
