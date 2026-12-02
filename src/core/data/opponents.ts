import type { ArchetypeIndex, Archetype } from '../analysis/archetypes'
import type { Format, ManaColor } from '../models'
import { hashSeed, int, mulberry32 } from '../rand'

/**
 * Real MTGTop8 archetypes the demo opponents play, one per demo color pair
 * where the format has one (copied from public/data/archetypes.json, built
 * 2026-12-02; archetypesFile.test checks they still match it). Colors with no
 * entry keep their generic deck type, so the demo shows both. Tests use these
 * as the fake archetype list.
 */
export const DEMO_OPPONENTS: Partial<Record<Format, Archetype[]>> = {
  // Cards of which any two name the deck against the full file too (given the deck's colors): mostly ones no other archetype in the format lists.
  Standard: [
    { name: 'Red Deck Wins', colors: ['R'], style: 'Aggro', cards: ['Emberheart Challenger', 'Hired Claw', 'Nova Hellkite', 'Stadium Headliner', 'Sunspine Lynx'] },
    { name: 'Dimir Control', colors: ['U', 'B'], style: 'Control', cards: ['The Theorist, Jace Beleren', 'Strategic Betrayal'] },
    { name: 'Golgari Control', colors: ['B', 'G'], style: 'Control', cards: ['Emeritus of Abundance', 'Maelstrom Pulse', 'Mosswood Dreadknight', 'Vraska, the Cutting Glare', 'Witherbloom Charm'] },
    { name: 'Izzet Control', colors: ['U', 'R'], style: 'Control', cards: ['Prismari Charm', 'Traumatic Critique', 'Eddymurk Crab', 'Get Out', 'Hearth Elemental'] },
    { name: 'Mono Green Aggro', colors: ['G'], style: 'Aggro', cards: ['Carnivorous Cultivator', 'Earthbender Ascension', 'Royal Treatment', 'Surrak, Elusive Hunter'] },
    { name: 'Orzhov Aggro', colors: ['W', 'B'], style: 'Aggro', cards: ['Aunt May', 'Federation Outpost', 'Hinterland Sanctifier'] },
  ],
  Pioneer: [
    { name: 'Red Deck Wins', colors: ['R'], style: 'Aggro', cards: ['Kumano Faces Kakkazan', 'Monastery Swiftspear', 'Slickshot Show-Off', 'Soul-Scar Mage', 'Sunspine Lynx'] },
    { name: 'Dimir Control', colors: ['U', 'B'], style: 'Control', cards: ['Drown in the Loch', 'Spell Pierce'] },
    { name: 'Weenie White', colors: ['W'], style: 'Aggro', cards: ['Zack Fair', "Basri, Tomorrow's Champion", 'Brave the Elements', 'The Queen of Dale'] },
    { name: 'The Rock (Golgari Control)', colors: ['B', 'G'], style: 'Midrange', cards: ['Abrupt Decay', 'Badgermole Cub', 'Culling Ritual', 'Graveyard Trespasser'] },
    { name: 'Arclight Phoenix', colors: ['U', 'R'], style: 'Aggro', cards: ['Arclight Phoenix', "Artist's Talent", 'Fiery Impulse', 'Lightning Axe', 'Picklock Prankster'] },
    // Greasefang Parhelion, the demo's combo deck before, is white-black-green in the current list: Lotus Field is the combo deck now.
    { name: 'Lotus Field', colors: ['G'], style: 'Combo', cards: ['Aftermath Analyst', 'Arboreal Grazer', 'Lumra, Bellow of the Woods', 'Scapeshift', 'Spelunking'] },
    { name: 'Orzhov Control', colors: ['W', 'B'], style: 'Control', cards: ["Caretaker's Talent", 'Get Lost', 'Sanctum Lurker', 'Vanishing Verse'] },
  ],
  // MTGTop8 has too few recent Historic events to name its decks: Historic opponents keep their generic type.
}

export const DEMO_ARCHETYPES: ArchetypeIndex = { source: 'MTGTop8', url: 'https://mtgtop8.com/index', builtAt: '2026-12-02', formats: DEMO_OPPONENTS }

const same = (a: readonly ManaColor[], b: readonly ManaColor[]) => a.length === b.length && a.every((c) => b.includes(c))

/**
 * What a demo opponent showed in a game: a few of their archetype's signature
 * cards (now and then just one, which isn't enough to name the deck). Its own
 * random stream, so the rest of the demo game never changes.
 */
export function demoOpponentCards(format: Format, colors: readonly ManaColor[], gameId: string): string[] | undefined {
  const a = DEMO_OPPONENTS[format]?.find((x) => same(x.colors, colors))
  if (!a) return undefined
  const rand = mulberry32(hashSeed(`${gameId}:opp`))
  const n = rand() < 0.15 ? 1 : int(rand, 2, 4)
  const pool = [...a.cards]
  const out: string[] = []
  while (out.length < n && pool.length) out.push(pool.splice(Math.floor(rand() * pool.length), 1)[0])
  return out.sort()
}
