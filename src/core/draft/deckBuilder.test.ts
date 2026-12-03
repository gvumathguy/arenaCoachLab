import { describe, expect, it } from 'vitest'
import { TAG, factsFromRow, type CardFacts } from './cardFacts'
import { MIN_SPELLS, buildDecks, splitLands, type DeckInputs } from './deckBuilder'
import { buildToArena, type PoolCard } from './landPlan'
import type { ManaColor } from '../models'

let next = 1
const card = (name: string, colors: string, manaValue: number, typeLine = 'Creature', manaCost?: string): PoolCard => ({
  grpId: next++,
  name,
  colors: colors.split('').filter(Boolean) as ManaColor[],
  manaValue,
  manaCost,
  typeLine,
  type: /Land/.test(typeLine) ? 'land' : /Creature/.test(typeLine) ? 'creature' : 'spell',
})
/** `n` creatures of one colour spread over the curve (2, 3, 4, 2, 3, 5 …). */
const creatures = (n: number, colors: string, prefix = colors) => Array.from({ length: n }, (_, i) => card(`${prefix} Creature ${i + 1}`, colors, [2, 3, 4, 2, 3, 5][i % 6]))
const inputs = (o: { rated?: Record<string, number>; facts?: Record<string, CardFacts>; lands?: number } = {}): DeckInputs => ({
  rated: (c) => o.rated?.[c.name] ?? 0.55,
  mean: 0.55,
  facts: (c) => o.facts?.[c.name],
  lands: o.lands,
})
const removal = factsFromRow([0, TAG.removal | TAG.text])

describe('buildDecks', () => {
  it('suggests nothing before there are enough spells for a deck', () => {
    expect(MIN_SPELLS).toBe(15)
    expect(buildDecks(creatures(14, 'W'), inputs())).toEqual([])
  })

  it('gives up to three builds, one per colour pair, best first, each with 23 spells and 17 lands', () => {
    const pool = [...creatures(13, 'W'), ...creatures(12, 'U'), ...creatures(11, 'R')]
    const rated: Record<string, number> = {}
    for (const c of pool) rated[c.name] = c.colors[0] === 'W' ? 0.58 : c.colors[0] === 'U' ? 0.56 : 0.53
    const decks = buildDecks(pool, inputs({ rated }))
    expect(decks.map((d) => d.title)).toEqual(['WU', 'WR', 'UR'])
    for (const d of decks) {
      expect(d.spells).toHaveLength(23)
      expect(d.lands).toBe(17)
      expect(Object.values(d.basics).reduce((a, b) => a + b, 0)).toBe(17)
      expect(d.short).toBe(0)
      expect(d.spells.every((c) => c.colors.every((x) => d.colors.includes(x)))).toBe(true)
      expect(d.synopsis.map(([h]) => h)).toEqual(['Plan', 'Synergies', 'Key cards', 'How to play'])
    }
    expect(decks[0].score).toBeGreaterThan(decks[1].score)
    expect(decks[0].name).toMatch(/^White-Blue (aggro|midrange|control)$/)
    expect(decks[0].why).toMatch(/^WU: 23 creatures, curve \d\.\d$/)
    // The sideboard: the pair's own leftovers first, eight at most.
    expect(decks[0].sideboard).toHaveLength(8)
    expect(decks[0].sideboard.slice(0, 2).every((c) => 'WU'.includes(c.colors[0]))).toBe(true)
    // Spells come out by mana value, ready to read as a curve.
    const mvs = decks[0].spells.map((c) => c.manaValue ?? 0)
    expect([...mvs].sort((a, b) => a - b)).toEqual(mvs)
  })

  it('always plays its bombs and removal; a trick only takes a slot past the creature count', () => {
    const trick = factsFromRow([0, TAG.combatTrick | TAG.text])
    const pool = [
      ...creatures(14, 'G'),
      ...creatures(12, 'B'),
      card('Doom', 'B', 2, 'Instant'),
      card('Giant Growth', 'G', 1, 'Instant'),
      card('Wurm Lord', 'G', 7, 'Creature — Wurm'),
    ]
    const [d] = buildDecks(pool, inputs({ facts: { Doom: removal, 'Giant Growth': trick, 'Wurm Lord': factsFromRow([3, TAG.evasion | TAG.text, 7, 7]) } }))
    const names = d.spells.map((c) => c.name)
    expect(names).toContain('Doom')
    expect(names).toContain('Wurm Lord')
    // Lab: rather than a 22nd creature, the trick (live cuts tricks first, whatever the balance).
    expect(names).toContain('Giant Growth')
    expect(d.spells.filter((c) => c.type === 'creature')).toHaveLength(21)
    expect(d.why).toContain('1 removal')
    expect(d.synopsis.find(([h]) => h === 'Key cards')?.[1]).toMatch(/^Bombs: Wurm Lord\. Removal: Doom\./)
    expect(d.synopsis.find(([h]) => h === 'Plan')?.[1]).toContain('21 creatures and 2 noncreature spells: the pool has few good noncreature spells.')
  })

  it('keeps 15 to 17 creatures when the pool has noncreature spells close in quality, and says so in the plan', () => {
    const trick = factsFromRow([0, TAG.combatTrick | TAG.text])
    const draw = factsFromRow([0, TAG.cardAdvantage | TAG.text])
    const spells = [card('Brace', 'W', 1, 'Instant'), card('Rally Cry', 'W', 2, 'Instant'), card('Insight', 'U', 2, 'Sorcery'), card('Ponder Deep', 'U', 3, 'Sorcery'), card('Feint', 'U', 1, 'Instant'), card('Lift', 'W', 2, 'Instant')]
    const pool = [...creatures(13, 'W'), ...creatures(12, 'U'), ...spells]
    const facts: Record<string, CardFacts> = { Brace: trick, 'Rally Cry': trick, Feint: trick, Lift: trick, Insight: draw, 'Ponder Deep': draw }
    const [d] = buildDecks(pool, inputs({ facts }))
    const n = d.spells.filter((c) => c.type === 'creature').length
    expect(n).toBeGreaterThanOrEqual(15)
    expect(n).toBeLessThanOrEqual(17)
    expect(d.synopsis.find(([h]) => h === 'Plan')?.[1]).toContain(`${n} creatures and ${23 - n} noncreature spells, a sound balance.`)
    // A weak spell never takes a creature's place.
    const weak = buildDecks([...creatures(13, 'W'), ...creatures(12, 'U'), card('Dud', 'W', 2, 'Sorcery')], inputs({ rated: { Dud: 0.5 } }))[0]
    expect(weak.spells.map((c) => c.name)).not.toContain('Dud')
  })

  it('splashes a third colour only for a bomb or removal, and only with fixing in the pool', () => {
    const base = [...creatures(13, 'W'), ...creatures(12, 'U')]
    const dragon = card('Sky Tyrant', 'R', 5, 'Creature — Dragon', '{4}{R}')
    const vanillaRed = card('Hill Giant', 'R', 4)
    const rated = { 'Sky Tyrant': 0.66 }
    const facts = { 'Sky Tyrant': factsFromRow([3, TAG.evasion | TAG.text, 5, 5]), 'Evolving Wilds': factsFromRow([0, TAG.fixing | TAG.text]) }
    const without = buildDecks([...base, dragon, vanillaRed], inputs({ rated, facts }))[0]
    expect(without.spells.map((c) => c.name)).not.toContain('Sky Tyrant')
    const withFixing = buildDecks([...base, dragon, vanillaRed, card('Evolving Wilds', '', 0, 'Land')], inputs({ rated, facts }))[0]
    expect(withFixing.spells.map((c) => c.name)).toContain('Sky Tyrant')
    expect(withFixing.spells.map((c) => c.name)).not.toContain('Hill Giant')
    expect(withFixing.splash.map((c) => c.name)).toEqual(['Sky Tyrant'])
    expect(withFixing.colors).toEqual(['W', 'U', 'R'])
    expect(withFixing.title).toBe('WU+R')
    expect(withFixing.basics.R).toBe(3)
    expect(Object.values(withFixing.basics).reduce((a, b) => a + b, 0)).toBe(17)
    expect(withFixing.why).toContain('1 splashed')
    expect(withFixing.synopsis.find(([h]) => h === 'Key cards')?.[1]).toContain('Splash: Sky Tyrant (Red, with Evolving Wilds).')
  })

  it('follows the land count the player set, and says when a low curve wants one land fewer', () => {
    const pool = [...Array.from({ length: 16 }, (_, i) => card(`Two ${i}`, 'R', 2)), ...Array.from({ length: 12 }, (_, i) => card(`Three ${i}`, 'W', i % 2 ? 1 : 3))]
    const at17 = buildDecks(pool, inputs())[0]
    expect(at17.landHint).toMatch(/16 lands/)
    const at16 = buildDecks(pool, inputs({ lands: 16 }))[0]
    expect(at16.spells).toHaveLength(24)
    expect(at16.lands).toBe(16)
    expect(at16.landHint).toBeUndefined()
    expect(Object.values(at16.basics).reduce((a, b) => a + b, 0)).toBe(16)
    expect(buildToArena(at16).split('\n')[0]).toBe('Deck')
    expect(buildToArena(at16)).toMatch(/\n\d+ Mountain/)
  })

  it('short of a full deck in two colours it splashes a third only with fixing, and leaves the rest short', () => {
    const pool = [...creatures(9, 'B'), ...creatures(8, 'G'), ...creatures(7, 'U'), card('Iron Golem', '', 4, 'Artifact Creature')]
    const plain = buildDecks(pool, inputs())[0]
    // No fixing: the pair and the colourless card only, five short.
    expect(plain.colors).toHaveLength(2)
    expect(plain.splash).toEqual([])
    expect(plain.spells).toHaveLength(18)
    expect(plain.short).toBe(5)
    const wilds = card('Evolving Wilds', '', 0, 'Land')
    const fixed = buildDecks([...pool, wilds], inputs({ facts: { 'Evolving Wilds': factsFromRow([0, TAG.fixing | TAG.text]) } }))[0]
    expect(fixed.colors).toHaveLength(3)
    expect(fixed.splash).toHaveLength(4)
    expect(fixed.spells).toHaveLength(22)
    expect(fixed.short).toBe(1)
  })

  it('a spread mid-draft pool gives at most three colours, and a third only with fixing', () => {
    // Twenty spells over all five colours (a pool before the draft is done).
    const spread = (['W', 'U', 'B', 'R', 'G'] as const).flatMap((c) => creatures(4, c))
    for (const d of buildDecks(spread, inputs())) {
      expect(d.colors.length).toBeLessThanOrEqual(2)
      expect(d.splash).toEqual([])
      expect(d.spells.every((c) => c.colors.every((x) => d.colors.includes(x)))).toBe(true)
    }
    const facts = { 'Evolving Wilds': factsFromRow([0, TAG.fixing | TAG.text]) }
    for (const d of buildDecks([...spread, card('Evolving Wilds', '', 0, 'Land')], inputs({ facts }))) {
      expect(d.colors.length).toBeLessThanOrEqual(3)
      expect(new Set(d.splash.flatMap((c) => c.colors)).size).toBeLessThanOrEqual(1)
    }
  })

  it('writes the plan from the deck\'s own cards: tribes with a payoff, themes, fliers', () => {
    const knights = Array.from({ length: 4 }, (_, i) => card(`Knight ${i + 1}`, 'W', 2 + (i % 2), 'Creature — Human Knight'))
    const lord = card('Knight Captain', 'W', 3, 'Creature — Human Knight')
    const fliers = Array.from({ length: 4 }, (_, i) => card(`Drake ${i + 1}`, 'U', 3 + (i % 2), 'Creature — Drake'))
    const pool = [...knights, lord, ...fliers, ...creatures(8, 'W'), ...creatures(8, 'U')]
    const facts: Record<string, CardFacts> = { 'Knight Captain': factsFromRow([1, TAG.text, 2, 2, 'Knight']) }
    for (const f of fliers) facts[f.name] = factsFromRow([0, TAG.evasion | TAG.flying | TAG.text, 2, 2])
    const [d] = buildDecks(pool, inputs({ facts }))
    const text = Object.fromEntries(d.synopsis)
    expect(text.Plan).toMatch(/^White-Blue fliers \((aggro|midrange|control)\)\. /)
    expect(text.Synergies).toMatch(/^\d Knights \(.* and .*\), rewarded by Knight Captain\./)
    expect(text.Synergies).toMatch(/get past blockers: your main way to close the game\./)
    expect(text['How to play']).toMatch(/Lands: \d+ Plains, \d+ Island\.$/)
  })
})

describe('splitLands', () => {
  it('splits by coloured symbols, every colour at least one and a splash at least three', () => {
    expect(splitLands({ W: 12, U: 11 }, 17)).toEqual({ W: 9, U: 8 })
    expect(splitLands({ W: 20, U: 1 }, 17)).toEqual({ W: 16, U: 1 })
    expect(splitLands({ W: 12, U: 10, R: 1 }, 17, ['R'])).toEqual({ W: 7, U: 7, R: 3 })
  })
})
