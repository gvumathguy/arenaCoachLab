import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { screen, within } from '@testing-library/react'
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
  it('opens with the opening hand: the mulligan, the lands and the cards kept, and their mulligan', async () => {
    const g = games[0]
    const r = { ...g.replay, mulligans: 1, oppMulligans: 2, openingHand: [66515, 66515, 66531, 67440, 67440, 67440] }
    renderApp(`/app/matches/${bo1.matchId}`, { ...createFakeServices({ stepMs: 0, delayMs: 0, pro: true }), cards, replays: new MemoryReplayStore({ [bo1.id]: r }) })
    const open = await screen.findByTestId('opening-hand')
    expect(open).toHaveTextContent('Opening hand')
    expect(open).toHaveTextContent('Mulliganed to 6 (1 mulligan) · they mulliganed to 5 · 3 lands: Forest ×2, Swamp, Test Bear ×3')
    // Said once, in the opening hand, not again in the line under the heading.
    expect(screen.getByTestId('replay').querySelector('.replay__lede')).not.toHaveTextContent(/mulligan/)
  })

  it('a hand kept at seven says so', async () => {
    const g = games[0]
    renderApp(`/app/matches/${bo1.matchId}`, { ...createFakeServices({ stepMs: 0, delayMs: 0, pro: true }), cards, replays: new MemoryReplayStore({ [bo1.id]: { ...g.replay, mulligans: 0, oppMulligans: 0 } }) })
    expect(await screen.findByTestId('opening-hand')).toHaveTextContent(/Kept 7/)
  })

  it('says nothing about the opening hand when the log didn’t record it', async () => {
    const g = games[0]
    renderApp(`/app/matches/${bo1.matchId}`, { ...createFakeServices({ stepMs: 0, delayMs: 0, pro: true }), cards, replays: new MemoryReplayStore({ [bo1.id]: { ...g.replay, mulligans: 0, oppMulligans: 0, openingHand: [] } }) })
    await screen.findByTestId('replay')
    expect(screen.queryByTestId('opening-hand')).not.toBeInTheDocument()
  })

  it('tells the game one line per turn: what each side played, the damage, life after the turn', async () => {
    const g = games[0]
    renderApp(`/app/matches/${bo1.matchId}`, { ...createFakeServices({ stepMs: 0, delayMs: 0, pro: true }), cards, replays: new MemoryReplayStore({ [bo1.id]: g.replay }) })
    const replay = await screen.findByTestId('replay')
    expect(within(replay).getByText(/You were on the play/)).toBeInTheDocument()
    const rows = within(within(replay).getByRole('list', { name: 'Play by play' })).getAllByRole('listitem')
    expect(rows).toHaveLength(g.replay.turns.length)
    const firstLand = g.landDrops[0]
    const row = rows[g.replay.turns.findIndex((t) => t.turn === firstLand[0])]
    expect(row).toHaveTextContent(/Turn \d+ · You/)
    expect(row).toHaveTextContent(/You played/)
    // No hand or board dumps: the hand only shows with a flag.
    expect(within(replay).queryByRole('region', { name: 'Your hand' })).not.toBeInTheDocument()
    expect(rows[rows.length - 1]).toHaveTextContent(/won the game|conceded/)
  })

  it('shows only what happened: no flags or advice, even where a play would be flagged', async () => {
    const g = games[0]
    const at = g.replay.turns.findIndex((t, i) => i > 0 && i < g.replay.turns.length - 1 && t.mine)
    const r = { ...g.replay, turns: g.replay.turns.map((t, i) => (i === at ? { ...t, offered: { land: false, castable: [67440] } } : t)) }
    renderApp(`/app/matches/${bo1.matchId}`, { ...createFakeServices({ stepMs: 0, delayMs: 0, pro: true }), cards, replays: new MemoryReplayStore({ [bo1.id]: r }) })
    const rows = within(await screen.findByRole('list', { name: 'Play by play' })).getAllByRole('listitem')
    expect(rows[at]).not.toHaveTextContent(/castable/)
    expect(document.querySelectorAll('.pbp__flag, .is-flagged')).toHaveLength(0)
    expect(screen.queryByText(/worth a look|nothing flagged/)).toBeNull()
  })

  it('free: an older game’s replay is Pro; a recent one shows the full play by play with no lock', async () => {
    const newest = [...FIXTURE_MATCHES].sort((a, b) => b.playedAt.localeCompare(a.playedAt))
    const old = newest[newest.length - 1]
    const r = { ...games[0].replay, turns: games[0].replay.turns.map((t, i) => (t.mine && i < 6 ? { ...t, offered: { land: true, castable: [67440] } } : t)) }
    const a = renderApp(`/app/matches/${old.matchId}`, { ...createFakeServices({ stepMs: 0, delayMs: 0 }), cards, replays: new MemoryReplayStore({ [old.id]: r }) })
    expect(await screen.findByTestId('pro-lock')).toHaveTextContent('Replays of older games are part of Pro')
    a.unmount()
    const recent = newest[0]
    renderApp(`/app/matches/${recent.matchId}`, { ...createFakeServices({ stepMs: 0, delayMs: 0 }), cards, replays: new MemoryReplayStore({ [recent.id]: r }) })
    await screen.findByRole('list', { name: 'Play by play' })
    expect(document.querySelectorAll('.pbp__flag')).toHaveLength(0)
    expect(screen.queryByTestId('pro-lock')).toBeNull()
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
