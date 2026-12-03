/**
 * Stat highlights (mockups/stat-highlights/SPEC.md) on the pages that carry them, on demo data and on a
 * real player's synced games.
 */
import { screen, within } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'
import { createFakeServices } from '../core/services/appServices'
import { realPlayerLog } from '../core/log/fixtures/realPlayer'
import { playerServices } from '../test/playerServices'
import { renderApp } from '../test/renderApp'

afterEach(() => localStorage.clear())

const pro = () => createFakeServices({ stepMs: 0, delayMs: 0, pro: true })

describe('Analysis › Cards', () => {
  it('picks the best and trouble card among cards drawn in 20+ games, and flags them by the rule', async () => {
    renderApp('/app/analysis/cards', pro())
    const best = (await screen.findByText('Best card')).closest('.a-kpi')!
    expect(best).toHaveTextContent('Opal Feast')
    expect(best).toHaveTextContent(/71% when drawn · 45 games/)
    expect(best).toHaveClass('is-standout')
    expect(within(best as HTMLElement).getByText('Standout')).toBeInTheDocument()
    const trouble = screen.getByText('Trouble card').closest('.a-kpi')!
    expect(trouble).toHaveTextContent('Frost Rally')
    expect(trouble).toHaveClass('is-weak')
    expect(within(trouble as HTMLElement).getByText('Needs work')).toBeInTheDocument()
    // Cards seen is a count: never flagged.
    expect(screen.getByText('Cards seen').closest('.a-kpi')).not.toHaveClass('hl-tile')
    // The table: one chip of each at most.
    const table = screen.getByRole('table', { name: 'Cards you draw' })
    expect(within(table).queryAllByText('Standout').length).toBeLessThanOrEqual(1)
    expect(within(table).queryAllByText('Needs work').length).toBeLessThanOrEqual(1)
  })
})

describe('Analysis › Overview', () => {
  it('leaves the demo’s 51% match win rate and its streak and Last 10 unflagged', async () => {
    renderApp('/app/analysis', pro())
    const match = (await screen.findByText('Match win rate')).closest('.a-kpi')!
    expect(match).not.toHaveClass('hl-tile')
    const sum = screen.getByRole('heading', { name: 'Summary' }).parentElement!
    for (const k of ['Streak', 'Last 10', 'Average turns']) expect(within(sum).getByText(k).parentElement).not.toHaveClass('hl-pair')
  })
})

describe('Analysis › Matchups', () => {
  it('caps the table at one standout and one needs work', async () => {
    renderApp('/app/analysis/matchups', pro())
    const table = await screen.findByRole('table', { name: 'Matchups' })
    expect(within(table).queryAllByText('Standout').length).toBeLessThanOrEqual(1)
    expect(within(table).queryAllByText('Needs work').length).toBeLessThanOrEqual(1)
  })
})

describe('Deck page', () => {
  it('flags the Win rate tile of a deck that passes the rule', async () => {
    renderApp('/app/decks/gilded-bastion')
    const rate = await screen.findByTestId('deck-rate')
    const tile = rate.closest('.deck-stat')!
    expect(tile).toHaveClass('is-standout')
    expect(within(tile as HTMLElement).getByText('Standout')).toBeInTheDocument()
  })
  it('says how early a small deck is instead', async () => {
    renderApp('/app/decks/prism-court')
    const tile = (await screen.findByTestId('deck-rate')).closest('.deck-stat')!
    expect(tile).not.toHaveClass('hl-tile')
    expect(tile).toHaveTextContent('Early · 10 of 20')
  })
})

describe('Constructed format page', () => {
  it('flags the Results tile by the format rule', async () => {
    renderApp('/app/constructed/Pioneer')
    const results = await screen.findByRole('region', { name: 'Results' })
    expect(results).toHaveClass('is-weak')
    expect(within(results).getByText('Needs work')).toBeInTheDocument()
  })
})

describe('on a real player’s synced games', () => {
  it('shows no flags under the minimums, only how early each deck is', async () => {
    renderApp('/app', playerServices(realPlayerLog().imported()))
    const grid = await screen.findByRole('list', { name: 'Decks' })
    expect(within(grid).queryByText('Standout')).toBeNull()
    expect(within(grid).queryByText('Needs work')).toBeNull()
    expect(within(grid).getAllByText(/^Early · \d+ of 20$/).length).toBeGreaterThan(0)
    // Nothing from the demo mixes in.
    expect(within(grid).queryByText('Gilded Bastion')).toBeNull()
  })
})
