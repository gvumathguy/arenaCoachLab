import { describe, expect, it } from 'vitest'
import { colorWords, colorsFromName, deckTypeName, styleFromName } from './deckType'

describe('deck type names', () => {
  it('two colors follow the guild order players say', () => {
    expect(colorWords(['B', 'G'])).toBe('Green-Black')
    expect(colorWords(['W', 'U'])).toBe('White-Blue')
    expect(colorWords(['B', 'R'])).toBe('Black-Red')
    expect(colorWords(['R', 'G'])).toBe('Red-Green')
    expect(colorWords(['G', 'W'])).toBe('Green-White')
    expect(colorWords(['W', 'B'])).toBe('White-Black')
    expect(colorWords(['U', 'R'])).toBe('Blue-Red')
    expect(colorWords(['G', 'U'])).toBe('Green-Blue')
    expect(colorWords(['U', 'B'])).toBe('Blue-Black')
    expect(colorWords(['R', 'W'])).toBe('Red-White')
  })

  it('one color is Mono-, three take the shard or wedge name, more are counted', () => {
    expect(colorWords(['R'])).toBe('Mono-Red')
    expect(colorWords(['B', 'R', 'G'])).toBe('Jund')
    expect(colorWords(['W', 'U', 'R'])).toBe('Jeskai')
    expect(colorWords(['W', 'U', 'B', 'G'])).toBe('Four-Color')
    expect(colorWords(['W', 'U', 'B', 'R', 'G'])).toBe('Five-Color')
    expect(colorWords([])).toBe('Colorless')
  })

  it('a deck type is the colors and the style', () => {
    expect(deckTypeName(['B', 'G'], 'Midrange')).toBe('Green-Black Midrange')
    expect(deckTypeName(['R'], 'Aggro')).toBe('Mono-Red Aggro')
    expect(deckTypeName(['U', 'R'])).toBe('Blue-Red')
  })

  it('reads colors from an archetype name when it says them', () => {
    expect(colorsFromName('The Rock (Golgari Control)')).toEqual(['B', 'G'])
    expect(colorsFromName('Mono Black Control')).toEqual(['B'])
    expect(colorsFromName('UW Control')).toEqual(['W', 'U'])
    expect(colorsFromName('Red Deck Wins')).toEqual(['R'])
    expect(colorsFromName('Weenie White')).toEqual(['W'])
    expect(colorsFromName('4/5C Control')).toBeNull()
    expect(colorsFromName('Lotus Field')).toBeNull()
  })

  it('reads the style from the name when it says one', () => {
    expect(styleFromName('The Rock (Golgari Control)')).toBe('Midrange')
    expect(styleFromName('Izzet Control')).toBe('Control')
    expect(styleFromName('Gruul Ramp')).toBe('Ramp')
    expect(styleFromName('Izzet Tempo')).toBe('Tempo')
    expect(styleFromName('Red Deck Wins')).toBe('Aggro')
    expect(styleFromName('Lotus Field')).toBeNull()
  })
})
