import { describe, expect, it } from 'vitest'
import { buildToArena, clampLands, curveCenter, curveFit, mainColors, pips, spellSlots, splitBasics, suggestBuild, type PoolCard } from './landPlan'
import { rankPack } from '../log/draftLog'

let id = 0
const card = (name: string, manaCost: string, colors: PoolCard['colors'], mv: number, type = 'creature'): PoolCard => ({ grpId: ++id, name, manaCost, colors, manaValue: mv, type })

describe('land count', () => {
  it('starts at 17 lands and 23 spells, and stays within 12–20', () => {
    expect(spellSlots(17)).toBe(23)
    expect(spellSlots(16)).toBe(24)
    expect(clampLands(9)).toBe(12)
    expect(clampLands(25)).toBe(20)
  })
  it('moves the curve: cheaper with fewer lands, top end with more', () => {
    expect(curveCenter(17)).toBe(3)
    expect(curveCenter(15)).toBe(2)
    expect(curveCenter(19)).toBe(4)
    expect(curveFit(6, 19)).toBeGreaterThan(curveFit(6, 17))
    expect(curveFit(6, 15)).toBeLessThan(curveFit(6, 17))
    expect(curveFit(2, 15)).toBeGreaterThan(curveFit(2, 17))
  })
  it('changes the pack order: a 6-drop climbs over a 2-drop with 19 lands', () => {
    const pack = [{ grpId: 1, colors: ['R'], manaValue: 2, type: 'spell' }, { grpId: 2, colors: ['R'], manaValue: 6, type: 'spell' }]
    expect(rankPack(pack, [], { lands: 15 })[0].grpId).toBe(1)
    expect(rankPack(pack, [], { lands: 20 })[0].grpId).toBe(2)
  })
})

describe('colors and basics', () => {
  it('reads colored symbols, hybrid counting for both', () => {
    expect(pips({ colors: ['W'], manaCost: '{2}{W}{W}' })).toEqual({ W: 2 })
    expect(pips({ colors: ['G', 'W'], manaCost: '{G/W}{G}' })).toEqual({ G: 2, W: 1 })
    expect(pips({ colors: ['U'], manaCost: undefined })).toEqual({ U: 1 })
  })
  it('picks the two colors with the most symbols', () => {
    expect(mainColors([card('a', '{R}{R}', ['R'], 2), card('b', '{G}', ['G'], 1), card('c', '{U}', ['U'], 1), card('d', '{G}{G}', ['G'], 2)])).toEqual(['G', 'R'])
  })
  it('splits basics by symbols, every used color gets one, totals the land count', () => {
    const spells = [card('a', '{R}{R}', ['R'], 2), card('b', '{1}{R}', ['R'], 2), card('c', '{G}', ['G'], 1)]
    const b = splitBasics(spells, ['R', 'G'], 17)
    expect((b.R ?? 0) + (b.G ?? 0)).toBe(17)
    expect(b.R).toBeGreaterThan(b.G!)
    expect(splitBasics([card('x', '{9}{G}', ['G'], 10), ...Array.from({ length: 30 }, (_, i) => card(`r${i}`, '{R}{R}{R}', ['R'], 3))], ['R', 'G'], 17).G).toBeGreaterThanOrEqual(1)
  })
})

describe('suggested build', () => {
  const pool: PoolCard[] = [
    ...Array.from({ length: 14 }, (_, i) => card(`Red ${i}`, i % 2 ? '{1}{R}' : '{R}', ['R'], i % 2 ? 2 : 1)),
    ...Array.from({ length: 12 }, (_, i) => card(`Green ${i}`, '{2}{G}', ['G'], 3)),
    card('Big Green', '{5}{G}{G}', ['G'], 7),
    card('Blue Splash', '{U}', ['U'], 1),
    card('Some Land', '', [], 0, 'land'),
  ]

  it('fills 40 − lands spell slots in the main colors, off-colors and lands left out', () => {
    const b = suggestBuild(pool, 17)
    expect(b.colors).toEqual(['R', 'G'])
    expect(b.needed).toBe(23)
    expect(b.spells).toHaveLength(23)
    expect(b.spells.some((s) => s.name === 'Blue Splash' || s.name === 'Some Land')).toBe(false)
    expect(Object.values(b.basics).reduce((a, n) => a + (n ?? 0), 0)).toBe(17)
  })

  it('more lands: fewer spells and room for the 7-drop; fewer lands: it is cut first', () => {
    expect(suggestBuild(pool, 13).spells.some((s) => s.name === 'Big Green')).toBe(true) // 27 slots take everything playable
    const at16 = suggestBuild(pool, 16)
    const at18 = suggestBuild(pool, 18)
    expect(at18.spells).toHaveLength(22)
    expect(at16.spells).toHaveLength(24)
    expect(suggestBuild(pool.slice(0, 26).concat(card('Big Green', '{5}{G}{G}', ['G'], 7)), 17).spells.some((s) => s.name === 'Big Green')).toBe(false)
  })

  it('counts how short the picks are of a full deck', () => {
    expect(suggestBuild(pool.slice(0, 10), 17).short).toBe(13)
  })

  it('exports for Arena with basics', () => {
    const text = buildToArena(suggestBuild(pool, 17))
    expect(text.startsWith('Deck\n')).toBe(true)
    expect(text).toMatch(/\n\d+ Mountain/)
    expect(text).toMatch(/\n\d+ Forest$/)
  })

  it('uses the colours it is given (your counted colours) instead of the pool\'s', () => {
    const b = suggestBuild(pool, 17, undefined, ['W', 'U'])
    expect(b.colors).toEqual(['W', 'U'])
    expect(b.spells.every((s) => s.colors.every((c) => c === 'W' || c === 'U'))).toBe(true)
    expect(suggestBuild(pool, 17, undefined, []).colors).toEqual(suggestBuild(pool, 17).colors)
  })
})
