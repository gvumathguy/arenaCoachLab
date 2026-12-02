import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import type { MatchResult } from '../../core/models'
import { StatTiles } from './StatTiles'

const m = (id: string, won: boolean, draw?: boolean): MatchResult => ({ id, deckId: 'd', playedAt: `2026-11-0${id}T00:00:00Z`, won, ...(draw ? { draw } : {}), opponentColors: [], onPlay: true, turns: 5 })

describe('StatTiles', () => {
  it('shows a draw count only when there are draws', () => {
    const { unmount } = render(<StatTiles matches={[m('1', true), m('2', false)]} />)
    expect(screen.getByText('Match wins – losses')).toBeInTheDocument()
    expect(document.querySelector('.is-draw')).toBeNull()
    unmount()
    render(<StatTiles matches={[m('1', true), m('2', false), m('3', false, true)]} />)
    expect(screen.getByText('Match wins – losses – draws')).toBeInTheDocument()
    expect(document.querySelector('.is-draw')).not.toBeNull()
  })
})
