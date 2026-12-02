import { describe, expect, it } from 'vitest'
import type { MatchResult } from '../models'
import { classifyOpponent, labelOpponents, type ArchetypeIndex } from './archetypes'
import { opponentLabel } from './formatProfile'

const INDEX: ArchetypeIndex = {
  source: 'MTGTop8',
  url: 'https://mtgtop8.com/index',
  builtAt: '2026-12-02',
  formats: {
    Pioneer: [
      { name: 'The Rock (Golgari Control)', colors: ['B', 'G'], style: 'Midrange', cards: ['Badgermole Cub', 'Graveyard Trespasser', 'Fatal Push', 'Thoughtseize', 'Abrupt Decay', 'Unholy Annex // Ritual Chamber'] },
      { name: 'Mono Black Control', colors: ['B'], style: 'Control', cards: ['Fatal Push', 'Thoughtseize', 'Sheoldred, the Apocalypse', 'Invoke Despair'] },
      { name: 'Izzet Control', colors: ['U', 'R'], style: 'Control', cards: ['Stormchaser\'s Talent', 'Fire // Ice', 'Consider', 'Galvanic Discharge'] },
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
})
