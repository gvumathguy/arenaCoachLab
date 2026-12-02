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

// Artifacts and enchantments that cost one to three, no creatures.
const FIXED = ['Temporary Lockdown', 'Portable Hole', 'Fable of the Mirror-Breaker', "Witch's Oven", 'Kumano Faces Kakkazan', 'Oni-Cult Anvil']

describe('inferStyle', () => {
  it('the test cards are in the bundled list', () => {
    for (const c of ['Monastery Swiftspear', 'Supreme Verdict', 'Graveyard Trespasser', 'Spell Pierce', 'Faerie Mastermind']) expect(cardOf(c), c).toBeDefined()
  })

  it('cheap creatures: Aggro', () => {
    expect(inferStyle(['Monastery Swiftspear', 'Soul-Scar Mage', 'Kumano Faces Kakkazan', 'Burst Lightning', 'Emberheart Challenger', 'Screaming Nemesis'], cardOf)).toBe('Aggro')
    expect(inferStyle(["Thalia's Lieutenant", 'Adeline, Resplendent Cathar', 'Thalia, Guardian of Thraben', 'Recruitment Officer', 'Brutal Cathar', 'Brave the Elements'], cardOf)).toBe('Aggro')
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

  it('says nothing when what was shown is cheap spells and almost no creatures: burn, or a bigger deck that has only shown its removal', () => {
    expect(inferStyle(['Burst Lightning', 'Play with Fire', 'Shock', 'Monastery Swiftspear', 'Lightning Strike', 'Kumano Faces Kakkazan'], cardOf)).toBeNull()
    // A skewed sample: a midrange deck's cheap interaction and one creature.
    expect(inferStyle(['Thoughtseize', 'Fatal Push', 'Abrupt Decay', 'Bitter Triumph', 'Go for the Throat', 'Graveyard Trespasser'], cardOf)).toBeNull()
  })

  it('cheap artifacts and enchantments are not Control', () => {
    for (const c of FIXED) expect(cardOf(c), c).toBeDefined()
    expect(inferStyle(FIXED, cardOf)).toBeNull()
  })

  it(`says nothing on fewer than ${MIN_STYLE_CARDS} known nonland cards`, () => {
    expect(MIN_STYLE_CARDS).toBe(6)
    expect(inferStyle(['Monastery Swiftspear', 'Soul-Scar Mage', 'Burst Lightning', 'Emberheart Challenger', 'Screaming Nemesis'], cardOf)).toBeNull()
    // Lands, repeats and cards the list doesn't know don't count.
    expect(inferStyle(['Monastery Swiftspear', 'monastery swiftspear', 'Soul-Scar Mage', 'Burst Lightning', 'Emberheart Challenger', 'Screaming Nemesis', 'Mountain', 'Not A Real Card'], cardOf)).toBeNull()
    expect(inferStyle([], cardOf)).toBeNull()
  })
})
