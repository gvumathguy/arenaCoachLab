import { describe, expect, it } from 'vitest'
import { deckRole } from './deckRole'

const c = (count: number, type: 'creature' | 'spell' | 'land', manaValue: number, kind?: 'instant' | 'sorcery' | 'enchantment') => ({ name: Math.random().toString(36), count, colors: [], type, manaValue, kind })

describe('deck role', () => {
  it('cheap and creature-heavy is aggro; few creatures or many instants and sorceries is control; between is midrange', () => {
    expect(deckRole({ cards: [c(22, 'land', 0), c(26, 'creature', 2), c(8, 'spell', 1, 'instant')] })).toBe('aggro')
    expect(deckRole({ cards: [c(26, 'land', 0), c(4, 'creature', 5), c(20, 'spell', 3, 'instant'), c(10, 'spell', 4, 'sorcery')] })).toBe('control')
    expect(deckRole({ cards: [c(24, 'land', 0), c(18, 'creature', 3.5), c(10, 'spell', 2, 'instant'), c(8, 'spell', 3, 'enchantment')] })).toBe('midrange')
    expect(deckRole({ cards: [c(17, 'land', 0)] })).toBe('midrange')
  })
})
