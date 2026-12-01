import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'
import { createFakeServices } from '../../core/services/appServices'
import { FIXTURE_MATCHES } from '../../core/fixtures'
import { record } from '../../core/stats'
import { renderApp } from '../../test/renderApp'

const total = FIXTURE_MATCHES.length
const { wins, losses } = record(FIXTURE_MATCHES)

describe('Dashboard', () => {
  it('shows the overall record from the fixtures', async () => {
    renderApp('/app')
    const games = await screen.findByTestId('stat-games')
    expect(games).toHaveTextContent(String(total))
    expect(screen.getByTestId('stat-record')).toHaveTextContent(`${wins}–${losses}`)
  })

  it('Sync runs, reports 6 new games, and the totals update once', async () => {
    renderApp('/app')
    await userEvent.click(screen.getByRole('button', { name: /sync/i }))
    expect(await screen.findByText(/6 new games/i)).toBeInTheDocument()
    await waitFor(() => expect(screen.getByTestId('stat-games')).toHaveTextContent(String(total + 6)))
  })

  it('the Sync button is busy and ignores presses while syncing', async () => {
    const services = createFakeServices({ stepMs: 40, delayMs: 0 })
    renderApp('/app', services)
    const button = screen.getByRole('button', { name: /sync/i })
    await userEvent.click(button)
    expect(button).toHaveAttribute('aria-busy', 'true')
    await userEvent.click(button)
    await screen.findByText(/6 new games/i, undefined, { timeout: 2000 })
    expect(services.decks.allMatches()).toHaveLength(total + 6)
  })

  it('a deck card opens that deck', async () => {
    renderApp('/app')
    const grid = screen.getByRole('list', { name: /decks/i })
    await userEvent.click(within(grid).getByRole('link', { name: /ember rush/i }))
    expect(await screen.findByRole('heading', { level: 1, name: /ember rush/i })).toBeInTheDocument()
  })
})
