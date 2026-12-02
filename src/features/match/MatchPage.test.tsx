import { screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'
import { FIXTURE_COMMANDERS, FIXTURE_DECKS, FIXTURE_MATCHES, FIXTURE_RANKS, FIXTURE_RUNS } from '../../core/fixtures'
import { createFakeServices } from '../../core/services/appServices'
import { InMemoryDeckRepository } from '../../core/services/deckRepository'
import { renderApp } from '../../test/renderApp'

const bo3 = FIXTURE_MATCHES.filter((m) => m.matchId === FIXTURE_MATCHES.find((x) => x.bo === 'Bo3' && x.gameNo === 3)!.matchId)
const wins = bo3.filter((g) => g.won).length

describe('MatchPage', () => {
  it('summarises a Bo3 match', async () => {
    renderApp(`/app/matches/${bo3[0].matchId}`)
    const title = await screen.findByRole('heading', { level: 1 })
    expect(title).toHaveTextContent(`${wins > 1 ? 'Won' : 'Lost'} ${wins}–${bo3.length - wins} vs ${bo3[0].opponentArchetype}`)
    expect(screen.getAllByRole('tab')).toHaveLength(bo3.length)
  })

  it('shows three charts and a turn-by-turn list for the chosen game', async () => {
    renderApp(`/app/matches/${bo3[0].matchId}`)
    await userEvent.click(await screen.findByRole('tab', { name: /game 2/i }))
    for (const name of [/life/i, /board/i, /hand/i]) expect(screen.getByRole('img', { name })).toBeInTheDocument()
    const turns = screen.getByRole('list', { name: /turn by turn/i })
    expect(within(turns).getAllByRole('listitem')).toHaveLength(bo3[1].turns)
  })

  it('?game= picks that game, and picking a tab updates it', async () => {
    renderApp(`/app/matches/${bo3[0].matchId}?game=3`)
    expect(await screen.findByRole('tab', { name: /game 3/i })).toHaveAttribute('aria-selected', 'true')
    expect(screen.getByRole('tab', { name: /game 1/i })).toHaveAttribute('aria-selected', 'false')
    await userEvent.click(screen.getByRole('tab', { name: /game 1/i }))
    expect(screen.getByRole('tab', { name: /game 1/i })).toHaveAttribute('aria-selected', 'true')
  })

  it('an unknown ?game= falls back to the first game', async () => {
    renderApp(`/app/matches/${bo3[0].matchId}?game=9`)
    expect(await screen.findByRole('tab', { name: /game 1/i })).toHaveAttribute('aria-selected', 'true')
  })

  it('a Bo1 game has one tab', async () => {
    const bo1 = FIXTURE_MATCHES.find((m) => m.bo === 'Bo1')!
    renderApp(`/app/matches/${bo1.matchId}`)
    expect(await screen.findAllByRole('tab')).toHaveLength(1)
  })

  it('a drawn game reads as a draw, not a loss', async () => {
    const drawn = { id: 'draw-1', matchId: 'draw-1', deckId: FIXTURE_DECKS[0].id, playedAt: '2026-11-01T00:00:00Z', won: false, draw: true, matchOutcome: 'draw' as const, opponentColors: [], onPlay: true, turns: 0, bo: 'Bo1' as const, opponentName: 'Rival#123' }
    const decks = new InMemoryDeckRepository(FIXTURE_DECKS, [...FIXTURE_MATCHES, drawn], { runs: FIXTURE_RUNS, commanders: FIXTURE_COMMANDERS, ranks: FIXTURE_RANKS })
    renderApp('/app/matches/draw-1', { ...createFakeServices({ stepMs: 0, delayMs: 0 }), decks })
    expect(await screen.findByRole('heading', { level: 1 })).toHaveTextContent(/^Drew vs Rival/)
    expect(screen.getByRole('tab')).toHaveTextContent('Drew')
    expect(screen.getByRole('tab')).not.toHaveTextContent('Lost')
  })

  it('a draw without Arena’s match result still reads Drew (no 0–0–1), never Lost', async () => {
    const drawn = { id: 'draw-2', matchId: 'draw-2', deckId: FIXTURE_DECKS[0].id, playedAt: '2026-11-01T00:00:00Z', won: false, draw: true, opponentColors: [], onPlay: true, turns: 0, bo: 'Bo1' as const, opponentName: 'Rival#123' }
    const decks = new InMemoryDeckRepository(FIXTURE_DECKS, [...FIXTURE_MATCHES, drawn], { runs: FIXTURE_RUNS, commanders: FIXTURE_COMMANDERS, ranks: FIXTURE_RANKS })
    renderApp('/app/matches/draw-2', { ...createFakeServices({ stepMs: 0, delayMs: 0 }), decks })
    expect(await screen.findByRole('heading', { level: 1 })).toHaveTextContent(/^Drew vs Rival/)
  })

  it('a match Arena gave you after the opponent left says so beside the game score', async () => {
    const lost1 = { id: 'left-1', matchId: 'left-1', deckId: FIXTURE_DECKS[0].id, playedAt: '2026-11-01T00:00:00Z', won: false, matchOutcome: 'win' as const, opponentColors: [], onPlay: true, turns: 5, bo: 'Bo3' as const, opponentName: 'Rival#123' }
    const decks = new InMemoryDeckRepository(FIXTURE_DECKS, [...FIXTURE_MATCHES, lost1], { runs: FIXTURE_RUNS, commanders: FIXTURE_COMMANDERS, ranks: FIXTURE_RANKS })
    renderApp('/app/matches/left-1', { ...createFakeServices({ stepMs: 0, delayMs: 0 }), decks })
    expect(await screen.findByRole('heading', { level: 1 })).toHaveTextContent('Won 0–1 (opponent left) vs Rival')
  })
})
