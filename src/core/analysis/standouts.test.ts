import { describe, expect, it } from 'vitest'
import { blur, contours, levels } from '../cards/artContours'
import { FIXTURE_DECKS } from '../fixtures'
import type { MatchResult } from '../models'
import { standoutCards } from './standouts'

const card = (name: string, grpId: number | undefined, count: number, manaValue: number, type: 'creature' | 'spell' | 'land' = 'creature') => ({ name, grpId, count, manaValue, colors: ['U' as const], type })
const deck = { ...FIXTURE_DECKS[0], cards: [card('Island', 1, 20, 0, 'land'), card('Jace Beleren', 2, 2, 3, 'spell'), card('Bear', 3, 4, 2), card('Wall', 4, 4, 1), card('Made Up', undefined, 4, 5)] }
const game = (won: boolean, drawn: string[]): MatchResult => ({ id: Math.random().toString(36), deckId: deck.id, playedAt: '', won, opponentColors: [], onPlay: true, turns: 6, drawn })

describe('standout cards', () => {
  it('puts the cards you win with when drawn first, then fills with staples', () => {
    const games = [
      ...Array.from({ length: 6 }, () => game(true, ['Jace Beleren', 'Bear'])),
      ...Array.from({ length: 6 }, () => game(false, ['Wall', 'Bear'])),
    ]
    const s = standoutCards(deck, games)
    expect(s.map((x) => x.card.name)).toEqual(['Jace Beleren', 'Bear', 'Wall'])
    expect(s[0].why).toBe('100% when drawn · 6 games')
    expect(s[1].why).toBe('4 copies') // 50% when drawn is no better than the deck: a staple
  })
  it('with no games, the staples: most copies, then the costlier card; never a land or a card without art', () => {
    expect(standoutCards(deck, []).map((x) => x.card.name)).toEqual(['Bear', 'Wall', 'Jace Beleren'])
  })
})

describe('line art', () => {
  it('traces a bright square as one closed outline per level', () => {
    const w = 8, h = 8
    const g = new Float32Array(w * h)
    for (let y = 2; y < 6; y++) for (let x = 2; x < 6; x++) g[y * w + x] = 200
    const [path] = contours(g, w, h, [100])
    expect(path.split('L').length - 1).toBe(16) // the square's edge: 4 cells a side, plus the 4 corners cut diagonally
    expect(contours(g, w, h, [250])[0]).toBe('') // a level nothing crosses draws nothing
    expect(levels(blur(g, w, h))).toHaveLength(2)
    // Joined into lines: the whole square is one line, and a minimum length drops it.
    expect(contours(g, w, h, [100])[0].split('M').length - 1).toBe(1)
    expect(contours(g, w, h, [100], 100)[0]).toBe('')
  })
})

describe('turns in pairs', async () => {
  const { pairedTurn, gameLength } = await import('../models')
  it('counts your turn and theirs as one, on the play or the draw', () => {
    expect([1, 2, 3, 4, 19, 20].map(pairedTurn)).toEqual([1, 1, 2, 2, 10, 10])
    expect(gameLength({ gameTurns: 19, turns: 10 })).toBe(10)
    expect(gameLength({ turns: 7 })).toBe(7) // demo games already count your turns
  })
})
