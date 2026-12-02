import { screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'
import { FIXTURE_COMMANDERS, FIXTURE_MATCHES, FIXTURE_RUNS } from '../core/fixtures'
import { record } from '../core/stats'
import { renderApp } from '../test/renderApp'

describe('Constructed', () => {
  it('defaults to Standard and switches format', async () => {
    renderApp('/app/constructed')
    expect((await screen.findAllByText(/mythic/i)).length).toBeGreaterThan(0)
    expect(screen.getByRole('link', { name: /ember rush/i })).toBeInTheDocument()
    await userEvent.click(screen.getByRole('link', { name: /^historic$/i }))
    // One Constructed ladder: switching format keeps the same rank.
    expect(await screen.findByRole('link', { name: /mindsilt tempo/i })).toBeInTheDocument()
    expect(screen.getByRole('region', { name: 'Constructed rank' })).toHaveTextContent(/Mythic/)
    expect(screen.queryByRole('link', { name: /ember rush/i })).not.toBeInTheDocument()
  })
})

describe('Limited', () => {
  it('lists every run with record and gems', async () => {
    renderApp('/app/limited')
    const list = await screen.findByRole('list', { name: /runs/i })
    expect(within(list).getAllByRole('listitem')).toHaveLength(FIXTURE_RUNS.length)
    expect(within(list).getAllByText(/in progress/i)).toHaveLength(1)
  })
  it('run page shows picks by pack, the deck and its games', async () => {
    renderApp('/app/limited/run-1')
    expect(await screen.findByRole('heading', { level: 1, name: /7–1/ })).toBeInTheDocument()
    for (const p of [1, 2, 3]) expect(screen.getByRole('list', { name: `Pack ${p} picks` })).toBeInTheDocument()
    expect(within(screen.getByRole('list', { name: 'Pack 1 picks' })).getAllByRole('listitem')).toHaveLength(14)
    const games = within(screen.getByRole('list', { name: /run games/i })).getAllByRole('listitem')
    expect(games).toHaveLength(8)
  })
})

describe('Brawl', () => {
  it('lists commanders with records', async () => {
    renderApp('/app/brawl')
    for (const c of FIXTURE_COMMANDERS) {
      const r = record(FIXTURE_MATCHES.filter((m) => m.deckId === c.deckId))
      const card = within(await screen.findByRole('list', { name: 'Commanders' })).getByRole('link', { name: new RegExp(c.name) })
      expect(card).toHaveTextContent(`${r.wins}–${r.losses}`)
    }
  })
  it('commander page shows the deck and games', async () => {
    renderApp('/app/brawl/ixa')
    expect(await screen.findByRole('heading', { level: 1, name: /stormcaller ixa/i })).toBeInTheDocument()
    expect(screen.getByText(/100 cards/i)).toBeInTheDocument()
    expect(within(screen.getByRole('list', { name: /recent games/i })).getAllByRole('listitem').length).toBeGreaterThan(0)
  })
})
