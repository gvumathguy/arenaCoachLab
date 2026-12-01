import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'
import { FIXTURE_COMMANDERS, FIXTURE_DECKS, FIXTURE_MATCHES, FIXTURE_RANKS, FIXTURE_RUNS } from '../../core/fixtures'
import { parseLog } from '../../core/log/mtgaLogParser'
import { createFakeServices } from '../../core/services/appServices'
import { InMemoryCardService } from '../../core/services/cardService'
import { InMemoryDeckRepository, PlayerDeckRepository, SwitchableDeckRepository } from '../../core/services/deckRepository'
import { MemoryReplayStore } from '../../core/services/replayStore'
import { renderApp } from '../../test/renderApp'

const games = parseLog(readFileSync(join(__dirname, '../../core/log/fixtures/player_gre.log'), 'utf8')).games!
const cards = new InMemoryCardService([
  { grpId: 66515, name: 'Forest', colors: [], typeLine: 'Basic Land — Forest' },
  { grpId: 66531, name: 'Swamp', colors: [], typeLine: 'Basic Land — Swamp' },
  { grpId: 67440, name: 'Test Bear', colors: ['G'], typeLine: 'Creature — Bear', manaValue: 2 },
])
const bo1 = FIXTURE_MATCHES.find((m) => m.bo === 'Bo1')!

describe('replay on the match page', () => {
  it('steps through turns showing your hand, the boards and what happened', async () => {
    const g = games[0]
    renderApp(`/app/matches/${bo1.matchId}`, { ...createFakeServices({ stepMs: 0, delayMs: 0, pro: true }), cards, replays: new MemoryReplayStore({ [bo1.id]: g.replay }) })
    const replay = await screen.findByTestId('replay')
    expect(within(replay).getByText(/On the play · kept seven/)).toBeInTheDocument()
    expect(within(replay).getByText('Turn 1')).toBeInTheDocument()
    expect(within(replay).getByRole('region', { name: 'Your hand' })).toBeInTheDocument()
    await userEvent.click(within(replay).getByRole('button', { name: 'Next turn' }))
    expect(within(replay).getByText('Turn 2').parentElement).toHaveTextContent('their turn')
    // Their hand is only ever a count.
    expect(within(replay).getByText(/Their hand:/)).toHaveTextContent(/\d+ cards?/)
    // Your land drops show in "What happened".
    const first = g.landDrops.find(([t]) => t > 2)!
    for (let i = 2; i < first[0]; i++) await userEvent.click(within(replay).getByRole('button', { name: 'Next turn' }))
    expect(within(within(replay).getByRole('region', { name: 'What happened' })).getByText(/You played/)).toBeInTheDocument()
  })

  it('a flag’s turn button jumps the replay to that turn', async () => {
    const g = games[0]
    const r = { ...g.replay, turns: g.replay.turns.map((t, i) => (i === 2 && t.mine ? { ...t, offered: { land: false, castable: [67440] } } : t)) }
    const mine = r.turns.findIndex((t, i) => i === 2 && t.mine)
    renderApp(`/app/matches/${bo1.matchId}`, { ...createFakeServices({ stepMs: 0, delayMs: 0, pro: true }), cards, replays: new MemoryReplayStore({ [bo1.id]: r }) })
    const flags = await screen.findByRole('list', { name: 'Play flags' })
    if (mine >= 0) {
      const turn = r.turns[mine].turn
      await userEvent.click(within(flags).getByRole('button', { name: `Go to turn ${turn}` }))
      expect(screen.getByText(new RegExp(`^Turn ${turn}$`))).toBeInTheDocument()
      expect(screen.getByRole('list', { name: 'Flags this turn' })).toHaveTextContent('Test Bear castable')
    }
  })

  it('free: an older game’s replay is Pro; a recent one shows the first flag and counts the rest', async () => {
    const newest = [...FIXTURE_MATCHES].sort((a, b) => b.playedAt.localeCompare(a.playedAt))
    const old = newest[newest.length - 1]
    const r = { ...games[0].replay, turns: games[0].replay.turns.map((t, i) => (t.mine && i < 6 ? { ...t, offered: { land: true, castable: [67440] } } : t)) }
    const a = renderApp(`/app/matches/${old.matchId}`, { ...createFakeServices({ stepMs: 0, delayMs: 0 }), cards, replays: new MemoryReplayStore({ [old.id]: r }) })
    expect(await screen.findByTestId('pro-lock')).toHaveTextContent('Replays of older games are part of Pro')
    a.unmount()
    const recent = newest[0]
    renderApp(`/app/matches/${recent.matchId}`, { ...createFakeServices({ stepMs: 0, delayMs: 0 }), cards, replays: new MemoryReplayStore({ [recent.id]: r }) })
    const flags = await screen.findByRole('list', { name: 'Play flags' })
    expect(within(flags).getAllByRole('listitem')).toHaveLength(1)
    expect(screen.getByTestId('pro-lock')).toHaveTextContent(/more flags? in this game/)
  })

  it('your own game without detail says why, and the page still works', async () => {
    localStorage.clear()
    const demo = new InMemoryDeckRepository(FIXTURE_DECKS, FIXTURE_MATCHES, { runs: FIXTURE_RUNS, commanders: FIXTURE_COMMANDERS, ranks: FIXTURE_RANKS })
    const player = new PlayerDeckRepository()
    player.importData({ decks: [FIXTURE_DECKS[0]], matches: [{ id: 'real-1', matchId: 'real-1', deckId: FIXTURE_DECKS[0].id, playedAt: '2026-11-01T00:00:00Z', won: true, opponentColors: [], onPlay: true, turns: 0 }] })
    const decks = new SwitchableDeckRepository(demo, player, 'player')
    renderApp('/app/matches/real-1', { ...createFakeServices({ stepMs: 0, delayMs: 0 }), decks })
    expect(await screen.findByTestId('no-replay')).toHaveTextContent('Detailed Logs')
    expect(screen.queryByRole('heading', { name: 'Life' })).not.toBeInTheDocument()
  })
})
