import { describe, expect, it } from 'vitest'
import { averageBlocks } from './artPalette'
import { signatureCards } from '../../features/decks/DeckMosaic'
import { FIXTURE_DECKS } from '../fixtures'

describe('art palette', () => {
  it('averages pixels into tiles, row by row', () => {
    // 4×2 image: left half red, right half blue.
    const px = (r: number, g: number, b: number) => [r, g, b, 255]
    const data = [...px(255, 0, 0), ...px(255, 0, 0), ...px(0, 0, 255), ...px(0, 0, 255), ...px(255, 0, 0), ...px(255, 0, 0), ...px(0, 0, 255), ...px(0, 0, 255)]
    expect(averageBlocks(data, 4, 2, 2, 1)).toEqual(['#ff0000', '#0000ff'])
    expect(averageBlocks(data, 4, 2, 1, 1)).toEqual(['#800080'])
  })
  it('picks a deck’s signature cards: spells with an Arena id, most copies first', () => {
    const deck = { ...FIXTURE_DECKS[0], cards: [
      { name: 'Forest', count: 17, colors: [], type: 'land' as const, grpId: 1 },
      { name: 'Bear', count: 4, colors: ['G' as const], type: 'creature' as const, grpId: 2, manaValue: 2 },
      { name: 'Giant', count: 4, colors: ['G' as const], type: 'creature' as const, grpId: 3, manaValue: 6 },
      { name: 'Made Up', count: 4, colors: ['G' as const], type: 'creature' as const },
      { name: 'Growth', count: 2, colors: ['G' as const], type: 'spell' as const, grpId: 4, manaValue: 1 },
      { name: 'Elf', count: 1, colors: ['G' as const], type: 'creature' as const, grpId: 5, manaValue: 1 },
    ] }
    expect(signatureCards(deck).map((c) => c.name)).toEqual(['Giant', 'Bear', 'Growth'])
  })
})
