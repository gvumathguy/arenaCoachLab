import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'
import { createFakeServices } from '../../core/services/appServices'
import { record, winRate } from '../../core/stats'
import { FIXTURE_DECKS, FIXTURE_MATCHES } from '../../core/fixtures'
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
    await userEvent.click(screen.getByRole('button', { name: 'Sync' }))
    expect(await screen.findByRole('status')).toHaveTextContent(/6 new games/i)
    await waitFor(() => expect(screen.getByTestId('stat-games')).toHaveTextContent(String(total + 6)))
  })

  it('the Sync button is busy and ignores presses while syncing', async () => {
    const services = createFakeServices({ stepMs: 40, delayMs: 0 })
    renderApp('/app', services)
    const button = screen.getByRole('button', { name: 'Sync' })
    await userEvent.click(button)
    expect(button).toHaveAttribute('aria-busy', 'true')
    await userEvent.click(button)
    expect(await screen.findByRole('status', undefined, { timeout: 2000 })).toHaveTextContent(/6 new games/i)
    expect(services.decks.allMatches()).toHaveLength(total + 6)
  })

  it('a deck card opens that deck', async () => {
    renderApp('/app')
    const grid = screen.getByRole('list', { name: /decks/i })
    await userEvent.click(within(grid).getByRole('link', { name: /ember rush/i }))
    expect(await screen.findByRole('heading', { level: 1, name: /ember rush/i })).toBeInTheDocument()
  })

  it('Theme A: the record tile colors wins and losses', async () => {
    renderApp('/app')
    const rec = await screen.findByTestId('stat-record')
    expect(rec.querySelector('.is-win')).toHaveTextContent(String(wins))
    expect(rec.querySelector('.is-loss')).toHaveTextContent(String(losses))
  })

  it('Theme A: each deck card shows its games, a win/loss bar, a colored rate and "Open deck"', async () => {
    renderApp('/app')
    const grid = await screen.findByRole('list', { name: 'Decks' })
    const ember = FIXTURE_DECKS.find((d) => d.id === 'ember-rush')!
    const games = FIXTURE_MATCHES.filter((m) => m.deckId === ember.id)
    const card = within(grid).getByRole('link', { name: /ember rush/i })
    const r = record(games)
    expect(card).toHaveTextContent(`${r.wins + r.losses} matches`)
    expect(card).toHaveTextContent('Open deck')
    expect(card.querySelector('.deck-card__wl')).not.toBeNull()
    const rate = card.querySelector('.deck-card__rate')!
    expect(rate).toHaveClass((winRate(games) ?? 0) > 0.5 ? 'is-up' : 'is-down')
  })

  it('Theme A: next steps are numbered', async () => {
    renderApp('/app')
    const heading = await screen.findByRole('heading', { name: 'Next steps' })
    const nums = [...heading.parentElement!.querySelectorAll('.step__n')].map((n) => n.textContent)
    expect(nums.slice(0, 2)).toEqual(['1', '2'])
  })
})
