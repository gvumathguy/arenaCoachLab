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

  it('Theme A: each deck card shows its games (or how early it is), a win/loss bar, a plain rate and "Open deck"', async () => {
    renderApp('/app')
    const grid = await screen.findByRole('list', { name: 'Decks' })
    const card = (name: RegExp) => within(grid).getByRole('link', { name })
    const gilded = FIXTURE_MATCHES.filter((m) => m.deckId === FIXTURE_DECKS.find((d) => d.name === 'Gilded Bastion')!.id)
    const r = record(gilded)
    expect(card(/gilded bastion/i)).toHaveTextContent(`${r.wins + r.losses} matches`)
    expect(card(/gilded bastion/i)).toHaveTextContent('Open deck')
    expect(card(/gilded bastion/i).querySelector('.deck-card__wl')).not.toBeNull()
    // Under 20 matches: no flag, a line saying how far along it is.
    const ember = FIXTURE_MATCHES.filter((m) => m.deckId === 'ember-rush')
    const er = record(ember)
    expect(card(/ember rush/i)).toHaveTextContent(`Early · ${er.wins + er.losses} of 20`)
    expect(card(/prism court/i)).toHaveTextContent('Early · 10 of 20')
    expect(within(card(/prism court/i)).queryByText(/standout|needs work/i)).toBeNull()
    // Rates are plain ink: no deck is coloured just for being above or below 50%.
    expect(grid.querySelectorAll('.deck-card__rate.is-up, .deck-card__rate.is-down')).toHaveLength(0)
    expect(winRate(ember)).not.toBeNull()
  })

  it('flags at most one standout and one needs-work deck, by the 80% interval rule', async () => {
    renderApp('/app')
    const grid = await screen.findByRole('list', { name: 'Decks' })
    expect(within(grid).getAllByText('Standout')).toHaveLength(1)
    expect(within(grid).getAllByText('Needs work')).toHaveLength(1)
    const gilded = within(grid).getByRole('link', { name: /gilded bastion/i })
    expect(gilded).toHaveClass('is-standout')
    expect(within(gilded).getByText('Standout')).toBeInTheDocument()
    // The full sentence is there for screen readers and as the chip's title.
    expect(gilded).toHaveTextContent(/Standout: 67% over 45 matches/)
    expect(within(grid).getByRole('link', { name: /thornwake ramp/i })).toHaveClass('is-weak')
    // Skyforge Draft (14–7) passes too, but loses to Gilded Bastion in the grid.
    expect(within(grid).getByRole('link', { name: /skyforge draft/i })).not.toHaveClass('is-standout')
    // The format strip: Limited standout, Pioneer needs work; Standard passes but loses to Limited.
    const formats = screen.getByRole('list', { name: 'Your formats' })
    expect(within(formats).getByRole('link', { name: /^Limited/ })).toHaveClass('is-standout')
    expect(within(formats).getByRole('link', { name: /^Pioneer/ })).toHaveClass('is-weak')
    expect(within(formats).getByRole('link', { name: /^Standard/ })).not.toHaveClass('hl-tile')
    // The overall match win rate (51% over 331) is not flagged.
    expect(screen.getByTestId('stat-rate').closest('.tile')).not.toHaveClass('hl-tile')
  })

  it('computes flags on the filtered games', async () => {
    // One week: every deck is under its minimum, so nothing is flagged and the cards say how early they are.
    renderApp('/app?period=custom&from=2026-11-20&to=2026-11-26')
    const grid = await screen.findByRole('list', { name: 'Decks' })
    expect(within(grid).queryByText('Standout')).toBeNull()
    expect(within(grid).queryByText('Needs work')).toBeNull()
    expect(within(grid).getAllByText(/^Early · \d+ of 20$/).length).toBeGreaterThan(0)
  })

  it('Theme A: next steps are numbered', async () => {
    renderApp('/app')
    const heading = await screen.findByRole('heading', { name: 'Next steps' })
    const nums = [...heading.parentElement!.querySelectorAll('.step__n')].map((n) => n.textContent)
    expect(nums.slice(0, 2)).toEqual(['1', '2'])
  })
})
