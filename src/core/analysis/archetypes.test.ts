import { describe, expect, it } from 'vitest'
import type { MatchResult } from '../models'
import { classifyOpponent, labelOpponents, type ArchetypeIndex } from './archetypes'
import { archetypeName, opponentLabel, opponentType } from './formatProfile'
import type { CardFacts } from './playStyle'

const INDEX: ArchetypeIndex = {
  source: 'MTGTop8',
  url: 'https://mtgtop8.com/index',
  builtAt: '2026-12-02',
  formats: {
    Pioneer: [
      { name: 'The Rock (Golgari Control)', colors: ['B', 'G'], style: 'Midrange', cards: ['Badgermole Cub', 'Graveyard Trespasser', 'Fatal Push', 'Thoughtseize', 'Abrupt Decay', 'Unholy Annex // Ritual Chamber'] },
      { name: 'Mono Black Control', colors: ['B'], style: 'Control', cards: ['Fatal Push', 'Thoughtseize', 'Sheoldred, the Apocalypse', 'Invoke Despair'] },
      { name: 'Izzet Control', colors: ['U', 'R'], style: 'Control', cards: ['Stormchaser\'s Talent', 'Fire // Ice', 'Consider', 'Galvanic Discharge'] },
      { name: 'Arclight Phoenix', colors: ['U', 'R'], style: 'Aggro', cards: ['Arclight Phoenix', 'Consider', 'Fiery Impulse'] },
      { name: 'Greasefang Parhelion', colors: ['W', 'B'], style: 'Combo', cards: ['Greasefang, Okiba Boss', 'Parhelion II', 'Fatal Push'] },
      { name: 'Creativity', colors: ['U', 'R'], style: 'Combo', cards: ['Indomitable Creativity', 'Fire // Ice', 'Fiery Impulse'] },
    ],
    Standard: [
      { name: 'Golgari Midrange', colors: ['B', 'G'], style: 'Midrange', cards: ['Badgermole Cub', 'Graveyard Trespasser', 'Llanowar Elves', 'Cut Down'] },
    ],
  },
}

describe('classifyOpponent', () => {
  it('names the archetype whose signature cards the opponent showed', () => {
    expect(classifyOpponent(['Badgermole Cub', 'Abrupt Decay', 'Overgrown Tomb'], 'Pioneer', INDEX)?.name).toBe('The Rock (Golgari Control)')
  })

  it('matches a split or room card by its front face, in any case', () => {
    expect(classifyOpponent(['unholy annex', 'Graveyard Trespasser'], 'Pioneer', INDEX)?.name).toBe('The Rock (Golgari Control)')
  })

  it('falls back when only one signature card was seen', () => {
    expect(classifyOpponent(['Badgermole Cub', 'Swamp'], 'Pioneer', INDEX)).toBeNull()
  })

  it('falls back on a tie between archetypes that share their cards', () => {
    // Fatal Push and Thoughtseize are in both black decks.
    expect(classifyOpponent(['Fatal Push', 'Thoughtseize'], 'Pioneer', INDEX)).toBeNull()
  })

  it('breaks a tie as soon as one more card points one way', () => {
    expect(classifyOpponent(['Fatal Push', 'Thoughtseize', 'Sheoldred, the Apocalypse'], 'Pioneer', INDEX)?.name).toBe('Mono Black Control')
  })

  it("rules out archetypes whose colors can't hold what the opponent showed", () => {
    // Fatal Push + Thoughtseize tie the two black decks; a green card seen leaves only The Rock.
    expect(classifyOpponent(['Fatal Push', 'Thoughtseize'], 'Pioneer', INDEX, ['B', 'G'])?.name).toBe('The Rock (Golgari Control)')
    // A red card seen: neither black deck can be it.
    expect(classifyOpponent(['Fatal Push', 'Thoughtseize', 'Sheoldred, the Apocalypse'], 'Pioneer', INDEX, ['B', 'R'])).toBeNull()
  })

  it('never names a deck from two staples several archetypes share, whatever the colors', () => {
    // Only black cards seen, and one of the two black decks is mono-black: still not enough.
    expect(classifyOpponent(['Fatal Push', 'Thoughtseize'], 'Pioneer', INDEX, ['B'])).toBeNull()
  })

  it('breaks a tie of three or more cards by the archetype that is exactly the colors shown', () => {
    const shared = ['Fatal Push', 'Thoughtseize', 'Bitter Triumph']
    const index: ArchetypeIndex = { ...INDEX, formats: { Pioneer: [
      { name: 'Mono Black Aggro', colors: ['B'], style: 'Aggro', cards: [...shared, 'Knight of the Ebon Legion'] },
      // Mostly its own cards: a Rakdos deck would rarely show only the three it shares.
      { name: 'Rakdos Aggro', colors: ['B', 'R'], style: 'Aggro', cards: [...shared, 'Bloodtithe Harvester', 'Fable of the Mirror-Breaker', 'Kroxa, Titan of Death\'s Hunger', 'Bonecrusher Giant', 'Torch the Tower', 'Dreadhorde Arcanist', 'Kolaghan\'s Command'] },
    ] } }
    expect(classifyOpponent(shared, 'Pioneer', index, ['B'])?.name).toBe('Mono Black Aggro')
    expect(classifyOpponent(shared.slice(0, 2), 'Pioneer', index, ['B'])).toBeNull()
    // No colors known: nothing to break the tie with.
    expect(classifyOpponent(shared, 'Pioneer', index)).toBeNull()
  })

  it("doesn't break a tie by colors when the other deck shares most of its list: its other color could just be unseen", () => {
    // Simic Aggro is Mono Green Aggro's creatures plus two blue cards.
    const green = ['Llanowar Elves', 'Badgermole Cub', 'Pawpatch Formation', 'Keen-Eyed Curator', 'Sapling Nursery', 'Mossborn Hydra']
    const index: ArchetypeIndex = { ...INDEX, formats: { Standard: [
      { name: 'Mono Green Aggro', colors: ['G'], style: 'Aggro', cards: [...green, 'Esper Origins', 'Ouroboroid'] },
      { name: 'Simic Aggro', colors: ['G', 'U'], style: 'Aggro', cards: [...green, 'Quantum Riddler', 'Spell Pierce'] },
    ] } }
    // Three or four green cards both decks play, only green shown: a Simic deck does that often.
    expect(classifyOpponent(green.slice(0, 3), 'Standard', index, ['G'])).toBeNull()
    expect(classifyOpponent(green.slice(0, 4), 'Standard', index, ['G'])).toBeNull()
    // All six and still no blue card: by now a Simic deck would have shown one.
    expect(classifyOpponent(green, 'Standard', index, ['G'])?.name).toBe('Mono Green Aggro')
    // A card only Mono Green plays settles it at once.
    expect(classifyOpponent([...green.slice(0, 2), 'Ouroboroid'], 'Standard', index, ['G'])?.name).toBe('Mono Green Aggro')
  })

  it('lets one off-color card through (a splash, a hybrid, a stolen card) when three signature cards were seen', () => {
    const mono = ['Fatal Push', 'Thoughtseize', 'Sheoldred, the Apocalypse']
    // One red card among them: still Mono Black Control.
    expect(classifyOpponent([...mono, 'Shock'], 'Pioneer', INDEX, ['B', 'R'], cardOf)?.name).toBe('Mono Black Control')
    // Two red cards: a red-black deck, which the list doesn't have.
    expect(classifyOpponent([...mono, 'Shock', 'Lightning Strike'], 'Pioneer', INDEX, ['B', 'R'], cardOf)).toBeNull()
    // One gold card that adds two colors is not a splash.
    expect(classifyOpponent([...mono, 'Lightning Helix'], 'Pioneer', INDEX, ['W', 'B', 'R'], cardOf)).toBeNull()
    // A card the list doesn't know might be off-color too: with the red one, that's two.
    expect(classifyOpponent([...mono, 'Shock', 'Card #99999'], 'Pioneer', INDEX, ['B', 'R'], cardOf)).toBeNull()
    // Two signature cards aren't enough to overlook a color.
    expect(classifyOpponent(['Sheoldred, the Apocalypse', 'Invoke Despair', 'Shock'], 'Pioneer', INDEX, ['B', 'R'], cardOf)).toBeNull()
  })

  it('prefers an archetype that holds every color over one that needs a color overlooked', () => {
    // Three of The Rock's cards and three of Mono Black's, with green shown: The Rock.
    expect(classifyOpponent(['Fatal Push', 'Thoughtseize', 'Abrupt Decay', 'Sheoldred, the Apocalypse'], 'Pioneer', INDEX, ['B', 'G'], cardOf)?.name).toBe('The Rock (Golgari Control)')
  })

  it("names a deck from the one card it is named after", () => {
    expect(classifyOpponent(['Arclight Phoenix'], 'Pioneer', INDEX)?.name).toBe('Arclight Phoenix')
    expect(classifyOpponent(['Indomitable Creativity'], 'Pioneer', INDEX)?.name).toBe('Creativity')
    // Part of a card's name isn't enough: a sibling card ("Niv-Mizzet, Supreme" for "Niv-Mizzet Reborn") would name the deck.
    expect(classifyOpponent(['Greasefang, Okiba Boss'], 'Pioneer', INDEX)).toBeNull()
    expect(classifyOpponent(['Greasefang, Okiba Boss', 'Parhelion II'], 'Pioneer', INDEX)?.name).toBe('Greasefang Parhelion')
    const niv: ArchetypeIndex = { ...INDEX, formats: { Pioneer: [{ name: 'Niv-Mizzet Reborn', colors: [], style: 'Midrange', cards: ['Niv-Mizzet Reborn', 'Niv-Mizzet, Supreme', 'Bring to Light'] }] } }
    expect(classifyOpponent(['Niv-Mizzet, Supreme'], 'Pioneer', niv)).toBeNull()
    expect(classifyOpponent(['Niv-Mizzet Reborn'], 'Pioneer', niv)?.name).toBe('Niv-Mizzet Reborn')
    // Any other single card of theirs still isn't enough.
    expect(classifyOpponent(['Fiery Impulse'], 'Pioneer', INDEX)).toBeNull()
    expect(classifyOpponent(['Parhelion II'], 'Pioneer', INDEX)).toBeNull()
  })

  it("ignores other formats' archetypes", () => {
    // These two cards are a Standard signature too, but this game is Pioneer: only Pioneer names count.
    expect(classifyOpponent(['Llanowar Elves', 'Cut Down'], 'Pioneer', INDEX)).toBeNull()
    expect(classifyOpponent(['Llanowar Elves', 'Cut Down'], 'Standard', INDEX)?.name).toBe('Golgari Midrange')
  })

  it('leaves Limited, unknown formats, and a missing list alone', () => {
    expect(classifyOpponent(['Badgermole Cub', 'Abrupt Decay'], 'Limited', INDEX)).toBeNull()
    expect(classifyOpponent(['Badgermole Cub', 'Abrupt Decay'], 'Historic', INDEX)).toBeNull()
    expect(classifyOpponent(['Badgermole Cub', 'Abrupt Decay'], undefined, INDEX)).toBeNull()
    expect(classifyOpponent(['Badgermole Cub', 'Abrupt Decay'], 'Pioneer', undefined)).toBeNull()
  })
})

// Card facts as the bundled list has them.
const FACTS: Record<string, CardFacts> = {
  'lightning helix': { typeLine: 'Instant', manaValue: 2, colors: ['R', 'W'] },
  'graveyard trespasser': { typeLine: 'Creature - Human Werewolf', manaValue: 3, colors: ['B'] },
  'shock': { typeLine: 'Instant', manaValue: 1, colors: ['R'] },
  'lightning strike': { typeLine: 'Instant', manaValue: 2, colors: ['R'] },
  'fatal push': { typeLine: 'Instant', manaValue: 1, colors: ['B'] },
  'thoughtseize': { typeLine: 'Sorcery', manaValue: 1, colors: ['B'] },
  'abrupt decay': { typeLine: 'Instant', manaValue: 2, colors: ['B', 'G'] },
  'sheoldred, the apocalypse': { typeLine: 'Legendary Creature - Phyrexian Praetor', manaValue: 4, colors: ['B'] },
  'invoke despair': { typeLine: 'Sorcery', manaValue: 4, colors: ['B'] },
  'glissa sunslayer': { typeLine: 'Legendary Creature - Phyrexian Zombie Elf', manaValue: 3, colors: ['B', 'G'] },
  'mosswood dreadknight': { typeLine: 'Creature - Human Knight', manaValue: 2, colors: ['G'] },
  'tear asunder': { typeLine: 'Instant', manaValue: 2, colors: ['G'] },
  'llanowar elves': { typeLine: 'Creature - Elf Druid', manaValue: 1, colors: ['G'] },
}
const cardOf = (name: string) => FACTS[name.toLowerCase()]

describe('labelOpponents', () => {
  const game = (p: Partial<MatchResult>): MatchResult => ({ id: 'g', deckId: 'd', playedAt: '2026-11-20T10:00:00Z', won: true, opponentColors: ['B', 'G'], turns: 7, ...p })

  it('labels a Bo3 match from every card its games showed, the same on each game', () => {
    const games = [
      game({ id: 'm-g1', matchId: 'm', opponentCards: ['Badgermole Cub'], opponentArchetype: 'Black-Green Midrange' }),
      game({ id: 'm-g2', matchId: 'm', opponentCards: ['Abrupt Decay'], opponentArchetype: 'Black-Green Midrange' }),
    ]
    const out = labelOpponents(games, INDEX, () => 'Pioneer')
    expect(out.map((g) => g.opponentArchetype)).toEqual(['The Rock (Golgari Control)', 'The Rock (Golgari Control)'])
    // The generic deck type rides along, for the line under the name.
    expect(out.map((g) => g.opponentDeckType)).toEqual(['Green-Black Midrange', 'Green-Black Midrange'])
  })

  it('keeps the current label (and the same game object) when nothing matches', () => {
    const limited = game({ id: 'l', opponentCards: ['Badgermole Cub', 'Abrupt Decay'], opponentArchetype: 'Black-Green Midrange' })
    const unseen = game({ id: 'u' })
    const [a, b] = labelOpponents([limited, unseen], INDEX, (g) => (g.id === 'l' ? 'Limited' : 'Pioneer'))
    expect(a).toBe(limited)
    expect(b).toBe(unseen)
    expect(a.opponentArchetype).toBe('Black-Green Midrange')
  })

  it('gives an opponent no archetype matches a generic type: colors and the style their cards point to', () => {
    // No signature cards among these: bigger creatures with removal.
    const shown = ['Glissa Sunslayer', 'Mosswood Dreadknight', 'Sheoldred, the Apocalypse', 'Tear Asunder', 'Llanowar Elves', 'Invoke Despair']
    const [g] = labelOpponents([game({ opponentCards: shown })], INDEX, () => 'Pioneer', cardOf)
    expect(g.opponentArchetype).toBeUndefined() // never an invented archetype name
    expect(g.opponentDeckType).toBe('Green-Black Midrange')
    expect(opponentLabel(g)).toBe('Green-Black Midrange')
  })

  it('judges the style of a Bo3 opponent on every game, and a format with no list (Historic) too', () => {
    const games = [
      game({ id: 'm-g1', matchId: 'm', opponentCards: ['Glissa Sunslayer', 'Mosswood Dreadknight', 'Llanowar Elves'] }),
      game({ id: 'm-g2', matchId: 'm', opponentCards: ['Sheoldred, the Apocalypse', 'Tear Asunder', 'Invoke Despair'] }),
    ]
    expect(labelOpponents(games, INDEX, () => 'Historic', cardOf).map((g) => g.opponentDeckType)).toEqual(['Green-Black Midrange', 'Green-Black Midrange'])
  })

  it('stays colors only when too few cards were seen to say, in Limited and Brawl, and without card facts', () => {
    const six = ['Glissa Sunslayer', 'Mosswood Dreadknight', 'Sheoldred, the Apocalypse', 'Tear Asunder', 'Llanowar Elves', 'Invoke Despair']
    const few = game({ id: 'f', opponentCards: six.slice(0, 5) })
    const limited = game({ id: 'l', opponentCards: six })
    const brawl = game({ id: 'b', opponentCards: six })
    const out = labelOpponents([few, limited, brawl], INDEX, (g) => (g.id === 'l' ? 'Limited' : g.id === 'b' ? 'Brawl' : 'Pioneer'), cardOf)
    expect(out.map((g) => g.opponentDeckType)).toEqual([undefined, undefined, undefined])
    expect(out.map(opponentLabel)).toEqual(['Green-Black', 'Green-Black', 'Green-Black'])
    expect(labelOpponents([limited], INDEX, () => 'Pioneer')[0]).toBe(limited)
  })

  it('names from the cards and overlooks one off-color card with the card facts', () => {
    const [g] = labelOpponents([game({ opponentColors: ['B', 'R'], opponentCards: ['Fatal Push', 'Thoughtseize', 'Sheoldred, the Apocalypse', 'Shock'] })], INDEX, () => 'Pioneer', cardOf)
    expect(g.opponentArchetype).toBe('Mono Black Control')
    expect(g.opponentDeckType).toBe('Mono-Black Control')
  })

  it('returns the games unchanged without an index', () => {
    const games = [game({ opponentCards: ['Badgermole Cub', 'Abrupt Decay'] })]
    expect(labelOpponents(games, undefined, () => 'Pioneer')).toBe(games)
  })
})

describe('opponentLabel', () => {
  const g = (p: Partial<MatchResult>): MatchResult => ({ id: 'g', deckId: 'd', playedAt: '2026-11-20T10:00:00Z', won: true, opponentColors: [], turns: 7, ...p })
  it('falls back to the generic deck type, colors in the order players say them', () => {
    expect(opponentLabel(g({ opponentColors: ['B', 'G'] }))).toBe('Green-Black')
    expect(opponentLabel(g({ opponentColors: ['B', 'R', 'G'] }))).toBe('Jund')
    expect(opponentLabel(g({}))).toBe('Unknown deck')
    expect(opponentLabel(g({ opponentArchetype: 'Lotus Field' }))).toBe('Lotus Field')
  })

  it('is the archetype name when there is one, else the generic type', () => {
    expect(opponentLabel(g({ opponentColors: ['B', 'G'], opponentDeckType: 'Green-Black Midrange' }))).toBe('Green-Black Midrange')
    expect(opponentLabel(g({ opponentColors: ['B', 'G'], opponentArchetype: 'The Rock (Golgari Control)', opponentDeckType: 'Green-Black Midrange' }))).toBe('The Rock (Golgari Control)')
  })

  it('opponentType is the generic type whatever the label: under a name, as the label, or the colors', () => {
    expect(opponentType(g({ opponentColors: ['B', 'G'], opponentArchetype: 'The Rock (Golgari Control)', opponentDeckType: 'Green-Black Midrange' }))).toBe('Green-Black Midrange')
    expect(opponentType(g({ opponentColors: ['B', 'G'], opponentDeckType: 'Green-Black Midrange' }))).toBe('Green-Black Midrange')
    // Demo games carry a generic label and no archetype name.
    expect(opponentType(g({ opponentColors: ['B', 'G'], opponentArchetype: 'Green-Black Control' }))).toBe('Green-Black Control')
    expect(opponentType(g({ opponentColors: ['B', 'G'] }))).toBe('Green-Black')
    expect(opponentType(g({}))).toBe('')
  })

  it('archetypeName is only ever a name from the list', () => {
    expect(archetypeName(g({ opponentArchetype: 'The Rock (Golgari Control)', opponentDeckType: 'Green-Black Midrange' }))).toBe('The Rock (Golgari Control)')
    expect(archetypeName(g({ opponentArchetype: 'Green-Black Control' }))).toBeUndefined()
    expect(archetypeName(g({ opponentDeckType: 'Green-Black Midrange' }))).toBeUndefined()
  })
})
