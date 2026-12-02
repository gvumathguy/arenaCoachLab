import { screen, within } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { createFakeServices } from '../../core/services/appServices'
import type { MatchResult } from '../../core/models'
import { renderApp } from '../../test/renderApp'

const game = (id: string, format: MatchResult['format'], won: boolean): MatchResult => ({ id, matchId: id, deckId: 'whites', format, playedAt: `2026-11-1${id.length}T10:00:00Z`, won, opponentColors: [], onPlay: true, turns: 6, bo: 'Bo1' })

describe('Constructed format pages', () => {
  it('count each game in the format it was played in, and show the deck under both', async () => {
    const services = createFakeServices({ stepMs: 0, delayMs: 0 })
    services.decks.importData?.({
      decks: [{ id: 'whites', name: 'Whites Only', format: 'Standard', colors: ['W'], cards: [], source: 'arena' }],
      matches: [game('s', 'Standard', true), game('ss', 'Standard', false), game('p', 'Pioneer', true)],
    })
    const pioneerBefore = services.decks.allMatches().filter((m) => m.format === 'Pioneer' || (!m.format && services.decks.getDeck(m.deckId)?.format === 'Pioneer')).length
    renderApp('/app/constructed/Pioneer', services)
    expect(await screen.findByText(new RegExp(`${pioneerBefore} games? with`))).toBeInTheDocument()
    const list = screen.getByRole('heading', { name: 'Pioneer decks' }).parentElement!
    expect(within(list).getByRole('link', { name: /whites only/i })).toHaveTextContent('1–0')
  })
})
