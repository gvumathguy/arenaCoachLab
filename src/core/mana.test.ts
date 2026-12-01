import { describe, expect, it } from 'vitest'
import { MANA, deckAccent } from './mana'

describe('mana', () => {
  it('uses the standard WUBRG shades', () => {
    expect(MANA.W.fill).toBe('#F4ECD0')
    expect(MANA.U.fill).toBe('#4B9FE0')
    expect(MANA.B.fill).toBe('#8A7B8E')
    expect(MANA.R.fill).toBe('#B3261E')
    expect(MANA.G.fill).toBe('#3FA862')
  })
  it('colorless deck uses the colorless fill', () => {
    expect(deckAccent([]).solid).toBe('#B9B4AA')
  })
  it('mono-blue deck is solid blue', () => {
    expect(deckAccent(['U']).solid).toBe('#4B9FE0')
  })
  it('two-color deck gradient contains both fills', () => {
    const g = deckAccent(['W', 'U']).gradient
    expect(g).toContain('#F4ECD0')
    expect(g).toContain('#4B9FE0')
  })
})
