import { render, screen, within } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { formatProfile, opponentLabel } from '../../core/analysis/formatProfile'
import { FIXTURE_DECKS, FIXTURE_MATCHES } from '../../core/fixtures'
import type { MatchResult } from '../../core/models'
import { renderApp } from '../../test/renderApp'
import { FormatProfileView } from './FormatProfile'
import { KpiGrid } from '../dashboard/KpiGrid'

const g = (o: Partial<MatchResult>): MatchResult => ({ id: Math.random().toString(36), deckId: 'd', playedAt: '2026-11-01T00:00:00Z', won: true, opponentColors: [], onPlay: true, turns: 6, ...o })

describe('format profile', () => {
  it('names opponents by archetype, else by the colors they showed', () => {
    expect(opponentLabel(g({ opponentArchetype: 'Izzet Phoenix' }))).toBe('Izzet Phoenix')
    expect(opponentLabel(g({ opponentColors: ['R'] }))).toBe('Mono-Red')
    expect(opponentLabel(g({}))).toBe('Unknown deck')
  })
  it('takes mulligans and mana only from games with turn detail, and splits two-color decks by color', () => {
    const decks = [{ ...FIXTURE_DECKS[0], id: 'd', colors: ['U', 'R'] as const }] as never
    const p = formatProfile([
      g({ landsByTurn: [1, 2], keptCards: 6, mana: 'screw', won: false }),
      g({ landsByTurn: [1, 2, 3], keptCards: 7 }),
      g({ turns: 0 }), // an older record without detail
    ], decks)
    expect(p.detailed).toBe(2)
    expect(p.mulligan).toMatchObject({ rate: 0.5, mulled: { games: 1, winRate: 0 } })
    expect(p.mana?.find((m) => m.kind === 'screw')?.share).toBe(0.5)
    expect(p.colors).toEqual([{ color: 'U', share: 0.5 }, { color: 'R', share: 0.5 }])
  })
})

describe('draws in the last 10', () => {
  const games = [g({ won: true, playedAt: '2026-11-01T00:00:00Z' }), g({ won: false, draw: true, playedAt: '2026-11-02T00:00:00Z' }), g({ won: false, playedAt: '2026-11-03T00:00:00Z' })]
  it('credits MTGTop8 when an opponent carries an archetype name, not otherwise', () => {
    const decks = [{ ...FIXTURE_DECKS[0], id: 'd' }] as never
    const named = formatProfile([g({ opponentArchetype: 'The Rock (Golgari)', opponentDeckType: 'Green-Black Midrange', opponentColors: ['B', 'G'] })], decks)
    const { unmount } = render(<FormatProfileView p={named} name="Standard" />)
    expect(screen.getByRole('link', { name: 'MTGTop8' })).toHaveAttribute('href', 'https://www.mtgtop8.com/')
    unmount()
    render(<FormatProfileView p={formatProfile([g({ opponentColors: ["R"] })], decks)} name="Standard" />)
    expect(screen.queryByRole('link', { name: 'MTGTop8' })).toBeNull()
  })
  it('the format profile shows a draw as a neutral dot, not a loss', () => {
    const p = formatProfile(games, [])
    expect(p.last10).toEqual(['L', 'D', 'W'])
    render(<FormatProfileView p={p} name="Standard" />)
    expect(document.querySelectorAll('.fprof__dots .is-d')).toHaveLength(1)
    expect(document.querySelectorAll('.fprof__dots .is-l')).toHaveLength(1)
    expect(screen.getByLabelText('Last 3, newest first: L D W')).toBeInTheDocument()
  })
  it('the dashboard Last 10 counts the draw apart', () => {
    render(<KpiGrid games={games} decks={[]} />)
    expect(screen.getByText('1–1–1')).toBeInTheDocument()
    expect(document.querySelectorAll('.kpi__dots .is-d')).toHaveLength(1)
    expect(screen.getByText('L1')).toBeInTheDocument()
  })
})

describe('Constructed format page', () => {
  it('shows how you play the format: results, openings and mana, who you face', async () => {
    renderApp('/app/constructed/Pioneer')
    expect(await screen.findByRole('heading', { level: 1, name: 'Pioneer' })).toBeInTheDocument()
    expect(screen.getByRole('figure', { name: /Your games by deck color/ })).toBeInTheDocument()
    const open = screen.getByRole('region', { name: 'Openings and mana' })
    expect(within(open).getByText('On the play')).toBeInTheDocument()
    expect(within(open).getByText(/You mulliganed in/)).toBeInTheDocument()
    const opp = screen.getByRole('region', { name: 'Who you face' })
    const pioneer = FIXTURE_DECKS.filter((d) => d.format === 'Pioneer').map((d) => d.id)
    const top = formatProfile(FIXTURE_MATCHES.filter((m) => pioneer.includes(m.deckId)), FIXTURE_DECKS).opponents[0]
    expect(within(opp).getByText(top.label)).toBeInTheDocument()
  })
})
