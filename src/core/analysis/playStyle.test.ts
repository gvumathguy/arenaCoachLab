import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import type { CardRow } from '../cards/cardInfo'
import { inferStyle, MIN_STYLE_CARDS, type CardFacts } from './playStyle'

// The bundled card list the app ships (read from disk: the app fetches it at runtime).
const rows = Object.values(JSON.parse(readFileSync(join(__dirname, '../../../public/data/cards.json'), 'utf8')) as Record<string, CardRow>)
const byName = new Map<string, CardFacts>()
for (const [name, typeLine, manaValue] of rows) {
  byName.set(name.toLowerCase(), { typeLine, manaValue })
  byName.set(name.split(' // ')[0].toLowerCase(), { typeLine, manaValue })
}
const cardOf = (name: string) => byName.get(name.toLowerCase())

describe('inferStyle', () => {
  it('the test cards are in the bundled list', () => {
    for (const c of ['Monastery Swiftspear', 'Supreme Verdict', 'Graveyard Trespasser', 'Spell Pierce', 'Faerie Mastermind']) expect(cardOf(c), c).toBeDefined()
  })

  it('cheap creatures: Aggro', () => {
    expect(inferStyle(['Monastery Swiftspear', 'Soul-Scar Mage', 'Kumano Faces Kakkazan', 'Burst Lightning', 'Emberheart Challenger', 'Screaming Nemesis'], cardOf)).toBe('Aggro')
    expect(inferStyle(["Thalia's Lieutenant", 'Adeline, Resplendent Cathar', 'Thalia, Guardian of Thraben', 'Recruitment Officer', 'Brutal Cathar'], cardOf)).toBe('Aggro')
  })

  it('almost no creatures, spells that cost: Control', () => {
    expect(inferStyle(['No More Lies', 'Memory Deluge', 'Supreme Verdict', 'The Wandering Emperor', 'Absorb', 'March of Otherworldly Light'], cardOf)).toBe('Control')
  })

  it('bigger creatures with removal: Midrange', () => {
    expect(inferStyle(['Thoughtseize', 'Fatal Push', 'Graveyard Trespasser', 'Sheoldred, the Apocalypse', 'Glissa Sunslayer', 'Abrupt Decay', 'Mosswood Dreadknight'], cardOf)).toBe('Midrange')
    // Mostly removal seen so far, the creatures still cost three and four.
    expect(inferStyle(['Thoughtseize', 'Fatal Push', 'Abrupt Decay', 'Graveyard Trespasser', 'Sheoldred, the Apocalypse', 'Bitter Triumph'], cardOf)).toBe('Midrange')
  })

  it('a few cheap creatures backed by cheap instants: Tempo', () => {
    expect(inferStyle(['Spyglass Siren', 'Faerie Mastermind', 'Spell Pierce', 'Fatal Push', 'Go for the Throat', 'Phantom Interference', 'Enduring Curiosity'], cardOf)).toBe('Tempo')
  })

  it('cheap spells and almost no creatures (burn): Aggro', () => {
    expect(inferStyle(['Burst Lightning', 'Play with Fire', 'Shock', 'Monastery Swiftspear', 'Lightning Strike', 'Kumano Faces Kakkazan'], cardOf)).toBe('Aggro')
  })

  it(`says nothing on fewer than ${MIN_STYLE_CARDS} known nonland cards`, () => {
    expect(MIN_STYLE_CARDS).toBe(4)
    expect(inferStyle(['Monastery Swiftspear', 'Soul-Scar Mage', 'Burst Lightning'], cardOf)).toBeNull()
    // Lands, repeats and cards the list doesn't know don't count.
    expect(inferStyle(['Monastery Swiftspear', 'monastery swiftspear', 'Soul-Scar Mage', 'Burst Lightning', 'Mountain', 'Not A Real Card'], cardOf)).toBeNull()
    expect(inferStyle([], cardOf)).toBeNull()
  })
})
