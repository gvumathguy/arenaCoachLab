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
  // Only cards no other archetype in the format lists, so the names hold against the full file too.
  Standard: [
    { name: 'Red Deck Wins', colors: ['R'], style: 'Aggro', cards: ['Emberheart Challenger', 'Hired Claw', 'Nova Hellkite', 'Stadium Headliner', 'Sunspine Lynx'] },
    { name: 'Dimir Control', colors: ['U', 'B'], style: 'Control', cards: ['The Theorist, Jace Beleren', 'Strategic Betrayal'] },
    { name: 'Golgari Control', colors: ['B', 'G'], style: 'Control', cards: ['Emeritus of Abundance', 'Maelstrom Pulse', 'Professor Dellian Fel', 'Vraska, the Cutting Glare', 'Witherbloom Charm'] },
    { name: 'Izzet Control', colors: ['U', 'R'], style: 'Control', cards: ['Prismari Charm', 'Traumatic Critique', 'Eddymurk Crab', 'Get Out', 'Hearth Elemental'] },
    { name: 'Mono Green Aggro', colors: ['G'], style: 'Aggro', cards: ['Sapling Nursery', 'Esper Origins'] },
    { name: 'Orzhov Aggro', colors: ['W', 'B'], style: 'Aggro', cards: ['Aunt May', 'Federation Outpost', 'Hinterland Sanctifier'] },
  ],
  Pioneer: [
    { name: 'Red Deck Wins', colors: ['R'], style: 'Aggro', cards: ['Kumano Faces Kakkazan', 'Reckless Rage', 'Burst Lightning', 'Screaming Nemesis', 'Soul-Scar Mage'] },
    { name: 'Dimir Control', colors: ['U', 'B'], style: 'Control', cards: ['Drown in the Loch', 'Spell Pierce'] },
    { name: 'Weenie White', colors: ['W'], style: 'Aggro', cards: ['Zack Fair', "Basri, Tomorrow's Champion", 'Brave the Elements', 'Erode'] },
    { name: 'The Rock (Golgari Control)', colors: ['B', 'G'], style: 'Midrange', cards: ['Abrupt Decay', 'Professor Dellian Fel'] },
    { name: 'Arclight Phoenix', colors: ['U', 'R'], style: 'Aggro', cards: ['Arclight Phoenix', "Artist's Talent", 'Fiery Impulse', 'Lightning Axe', 'Picklock Prankster'] },
    { name: 'Devotion to Green', colors: ['G'], style: 'Midrange', cards: ['Cavalier of Thorns', 'Garruk, Curse Breaker', 'Invasion of Ixalan', 'Kiora, Behemoth Beckoner', 'Oath of Nissa'] },
    { name: 'Greasefang Parhelion', colors: ['W', 'B'], style: 'Combo', cards: ['Greasefang, Okiba Boss', 'Parhelion II'] },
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
