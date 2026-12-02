import { act, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { FIXTURE_DECKS } from '../../core/fixtures'
import type { MatchResult } from '../../core/models'
import { createFakeServices } from '../../core/services/appServices'
import { InMemoryDeckRepository } from '../../core/services/deckRepository'
import { InMemoryLogSource } from '../../core/services/logSource'
import { MatchEndWatch } from '../../core/services/matchEndWatch'
import { renderApp } from '../../test/renderApp'
import { formatRoute } from './MatchEndNotice'

const COMPLETED = '{"matchGameRoomStateChangedEvent":{"gameRoomInfo":{"stateType":"MatchGameRoomStateType_MatchCompleted"}}}\n'
const game = (id: string, deckId: string, o: Partial<MatchResult> = {}): MatchResult => ({ id, matchId: id, deckId, playedAt: '2026-12-01T20:00:00Z', won: true, opponentColors: [], onPlay: true, turns: 4, opponentName: 'Rival#999', ...o })

describe('match-end watch', () => {
  it('syncs only when Arena writes the match-completed line, reading just what the log gained', async () => {
    const logs = new InMemoryLogSource([{ name: 'Player.log', text: 'old stuff\n' }])
    const repo = new InMemoryDeckRepository([], [])
    let syncs = 0
    const sync = { syncQuietly: async () => { syncs++; repo.addMatches([game(`m${syncs}`, 'd')]) } }
    const w = new MatchEndWatch(logs, sync, repo)
    await w.tick() // first look: remembers where the log ends
    logs.append('[UnityCrossThreadLogger] a turn happens\n')
    await w.tick()
    expect(syncs).toBe(0)
    // The line arrives cut in two between reads: still caught.
    logs.append(COMPLETED.slice(0, 60))
    await w.tick()
    logs.append(COMPLETED.slice(60))
    await w.tick()
    expect(syncs).toBe(1)
    expect(w.last?.games.map((g) => g.id)).toEqual(['m1'])
    await w.tick()
    expect(syncs).toBe(1)
  })

  it('knows each format’s page', () => {
    expect(formatRoute({ ...FIXTURE_DECKS[0], format: 'Pioneer' })).toBe('/app/constructed/Pioneer')
    expect(formatRoute({ ...FIXTURE_DECKS[0], format: 'Limited' })).toBe('/app/limited')
    expect(formatRoute({ ...FIXTURE_DECKS[0], format: 'Brawl' })).toBe('/app/brawl')
    // The game's own format wins over its deck's (a deck saved as Historic, played in Timeless).
    expect(formatRoute({ ...FIXTURE_DECKS[0], format: 'Historic' }, { format: 'Timeless', deckId: FIXTURE_DECKS[0].id })).toBe('/app/constructed/Timeless')
    expect(formatRoute({ ...FIXTURE_DECKS[0], format: 'Standard' }, { format: 'Limited', deckId: FIXTURE_DECKS[0].id })).toBe('/app/limited')
    expect(formatRoute(undefined, { format: 'Brawl', deckId: 'gone' })).toBe('/app/brawl')
  })

  it('from the dashboard, opens the format just played and says what was synced', async () => {
    const services = createFakeServices({ stepMs: 0, delayMs: 0 })
    const deck = services.decks.listDecks().find((d) => d.format === 'Historic' || d.format === 'Pioneer')!
    const logs = new InMemoryLogSource([{ name: 'Player.log', text: '' }])
    const watch = new MatchEndWatch(logs, { syncQuietly: async () => services.decks.addMatches?.([game('fresh-1', deck.id, { bo: 'Bo3', gameWins: 2, gameLosses: 1 })]) }, services.decks)
    renderApp('/app', { ...services, logs, matchEndWatch: watch })
    expect(await screen.findByRole('heading', { level: 1, name: 'Dashboard' })).toBeInTheDocument()
    await act(async () => {
      await watch.tick()
      logs.append(COMPLETED)
      await watch.tick()
    })
    expect(await screen.findByRole('heading', { level: 1, name: deck.format })).toBeInTheDocument()
    const note = screen.getByTestId('match-end')
    expect(note).toHaveTextContent('Won 2–1')
    expect(note).toHaveTextContent(`vs Rival with ${deck.name}`)
    expect(screen.getByRole('link', { name: 'Open match' })).toHaveAttribute('href', '/app/matches/fresh-1')
  })
})
