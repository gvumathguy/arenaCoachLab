import { describe, expect, it } from 'vitest'
import type { CardRating, SetRatings } from './ratingsAggregate'
import type { PoolCard } from './landPlan'
import {
  LATE_FROM_PICK,
  SECOND_COLOUR_SHARE,
  classifyPicks,
  colourLetters,
  curveCounts,
  defaultCounted,
  draftKey,
  fitLabel,
  fitOf,
  gradeOf,
  gradeScale,
  packLists,
  pickPosition,
  packSizeFrom,
  pickStatus,
  ratingFor,
  reasonFor,
  yourColours,
} from './draftPicks'

let id = 0
const card = (name: string, colors: PoolCard['colors'], mv = 3, type = 'creature'): PoolCard => ({ grpId: ++id, name, colors, manaValue: mv, type })

/** A set file whose gih values are 0.50 + k/100 for k in -10..10 (mean 0.50). */
function setWith(extra: Record<string, CardRating> = {}, n = 21): SetRatings {
  const cards: Record<string, CardRating> = {}
  for (let i = 0; i < n; i++) cards[`Filler ${i}`] = { gih: 0.5 + (i - (n - 1) / 2) / 100 }
  return { set: 'TST', event: 'PremierDraft', source: '17Lands', sourceUrl: 'https://www.17lands.com/public_datasets', license: 'CC BY 4.0', builtAt: '2026-12-01', games: 1000, baseline: 0.5, cards: { ...cards, ...extra } }
}

describe('grades', () => {
  const ratings = setWith()
  const scale = gradeScale(ratings)!
  it('measures the set: mean and population sd of gih', () => {
    expect(scale.mean).toBeCloseTo(0.5, 6)
    // population sd of -10..10 / 100
    expect(scale.sd).toBeCloseTo(Math.sqrt(110 / 3) / 100, 6)
  })
  it('average is C+, +1 sd B, +3 sd and beyond A+, -2 sd and below F', () => {
    expect(gradeOf({ gih: scale.mean }, scale)?.letter).toBe('C+')
    expect(gradeOf({ gih: scale.mean + scale.sd }, scale)?.letter).toBe('B')
    expect(gradeOf({ gih: scale.mean + 2 * scale.sd }, scale)?.letter).toBe('A-')
    expect(gradeOf({ gih: scale.mean + 3 * scale.sd }, scale)?.letter).toBe('A+')
    expect(gradeOf({ gih: scale.mean + 9 * scale.sd }, scale)?.letter).toBe('A+')
    expect(gradeOf({ gih: scale.mean - scale.sd }, scale)?.letter).toBe('C-')
    expect(gradeOf({ gih: scale.mean - 2 * scale.sd }, scale)?.letter).toBe('F')
    expect(gradeOf({ gih: scale.mean - 7 * scale.sd }, scale)).toEqual({ letter: 'F', rank: 0 })
  })
  it('has no grade without gih or without a scale', () => {
    expect(gradeOf({ ata: 2 }, scale)).toBeNull()
    expect(gradeOf(undefined, scale)).toBeNull()
    expect(gradeOf({ gih: 0.6 }, null)).toBeNull()
  })
  it('has no scale when fewer than 20 cards have gih', () => {
    expect(gradeScale(setWith({}, 19))).toBeNull()
    expect(gradeScale(undefined)).toBeNull()
  })
  it('finds a rating by name, or by the front face of a double-faced card', () => {
    const r = setWith({ 'Front Face': { gih: 0.6 } })
    expect(ratingFor(r, 'Front Face // Back Face')).toEqual({ gih: 0.6 })
    expect(ratingFor(r, 'Nope')).toBeUndefined()
    expect(ratingFor(undefined, 'Front Face')).toBeUndefined()
  })
})

describe('packLists', () => {
  const q = (scores: Record<string, number>) => (c: PoolCard) => scores[c.name] ?? 0
  it('is one list on quality alone when no colours count yet', () => {
    const pack = [card('Weak Red', ['R']), card('Strong Blue', ['U'])]
    const out = packLists(pack, [], q({ 'Strong Blue': 5, 'Weak Red': 1 }), 17)
    expect(out.mode).toBe('single')
    expect(out.overall.map((c) => c.name)).toEqual(['Strong Blue', 'Weak Red'])
  })
  it('after a red first pick: Best overall ignores colour, Best in your colours keeps red', () => {
    const pack = [card('Ridgeline Charger', ['R']), card('Gravetide Hex', ['B']), card('Sunlance Recruit', ['W'])]
    const out = packLists(pack, ['R'], q({ 'Gravetide Hex': 8, 'Ridgeline Charger': 6, 'Sunlance Recruit': 2 }), 17)
    expect(out.mode).toBe('two')
    expect(out.overall[0].name).toBe('Gravetide Hex')
    expect(out.overall[0].fit).toEqual({ kind: 'adds', adds: ['B'] })
    expect(out.inColours.map((c) => c.name)).toEqual(['Ridgeline Charger'])
  })
  it('counts colourless cards as in your colours', () => {
    const pack = [card('Iron Golem', [], 4, 'artifact'), card('Blue Bird', ['U'])]
    const out = packLists(pack, ['R'], () => 0, 17)
    expect(out.inColours.map((c) => c.name)).toEqual(['Iron Golem'])
    expect(out.inColours[0].fit.kind).toBe('any')
  })
  it('breaks quality ties by the curve, then by name', () => {
    const pack = [card('Zed Three', ['R'], 3), card('Abe Seven', ['R'], 7), card('Abe Three', ['R'], 3)]
    expect(packLists(pack, ['R'], () => 1, 17).overall.map((c) => c.name)).toEqual(['Abe Three', 'Zed Three', 'Abe Seven'])
  })
  it('leaves the in-colours list empty when nothing fits', () => {
    const out = packLists([card('Blue Bird', ['U'])], ['R'], () => 0, 17)
    expect(out.inColours).toEqual([])
  })
  it('without a ratings file, orders by colours and curve (rankPack)', () => {
    const counted = [card('Red One', ['R']), card('Red Two', ['R']), card('Red Three', ['R']), card('Red Four', ['R'])]
    const pack = [card('Blue Bird', ['U'], 3), card('Red Bird', ['R'], 3)]
    const out = packLists(pack, ['R'], () => 0, 17, { rated: false, counted })
    expect(out.overall[0].name).toBe('Red Bird')
  })
})

describe('which picks count', () => {
  it('turns an index into pack and pick for 14- and 15-card packs', () => {
    expect(pickPosition(0, 14)).toEqual({ pack: 1, pick: 1 })
    expect(pickPosition(13, 14)).toEqual({ pack: 1, pick: 14 })
    expect(pickPosition(14, 14)).toEqual({ pack: 2, pick: 1 })
    expect(pickPosition(14, 15)).toEqual({ pack: 1, pick: 15 })
    expect(pickPosition(31, 15)).toEqual({ pack: 3, pick: 2 })
  })
  it('uses a mark only when its grpId matches the pick', () => {
    const marks = { 3: { grpId: 77, mark: 'aside' as const } }
    expect(pickStatus(3, 77, marks, true)).toBe('aside')
    expect(pickStatus(3, 12, marks, true)).toBe('counted')
    expect(pickStatus(3, 12, marks, false)).toBe('late')
    expect(pickStatus(4, 1, { 4: { grpId: 1, mark: 'count' } }, false)).toBe('counted')
  })
})

describe('late picks start uncounted', () => {
  const scale = { mean: 0.5, sd: 0.02 }
  const C = { gih: 0.48 } // -1 sd: C-
  const atC = { gih: 0.49 } // -0.5 sd: C
  const atBminus = { gih: 0.505 } // +0.5 sd... rounds to B-
  it('pick 9 C counts; pick 10 C is late; pick 12 B- counts', () => {
    expect(defaultCounted({ pack: 1, pick: 9 }, atC, scale)).toBe(true)
    expect(defaultCounted({ pack: 1, pick: LATE_FROM_PICK }, atC, scale)).toBe(false)
    expect(defaultCounted({ pack: 2, pick: 10 }, C, scale)).toBe(false)
    expect(defaultCounted({ pack: 1, pick: 12 }, atBminus, scale)).toBe(true)
  })
  it('pick-order only: ATA 8.0 or later is late; unrated never is; Sealed counts everything', () => {
    expect(defaultCounted({ pack: 1, pick: 11 }, { ata: 8 }, null)).toBe(false)
    expect(defaultCounted({ pack: 1, pick: 11 }, { ata: 7.9 }, null)).toBe(true)
    expect(defaultCounted({ pack: 1, pick: 11 }, undefined, scale)).toBe(true)
    expect(defaultCounted(null, atC, scale)).toBe(true)
  })
  it('classifies a whole draft (marks win, late default otherwise)', () => {
    const picks = Array.from({ length: 11 }, (_, i) => card(`P${i}`, ['R']))
    const rating = (c: PoolCard) => (c.name === 'P10' || c.name === 'P9' ? atC : undefined)
    const st = classifyPicks(picks, { marks: { 0: { grpId: picks[0].grpId, mark: 'aside' } }, packSize: 14 }, rating, scale, false)
    expect(st[0]).toBe('aside')
    expect(st[9]).toBe('late')
    expect(st[8]).toBe('counted')
    expect(classifyPicks(picks, { marks: {} }, rating, scale, true).every((s) => s === 'counted')).toBe(true)
  })
})

describe('yourColours', () => {
  const pick = (colors: PoolCard['colors'], status: 'counted' | 'aside' | 'late' = 'counted', name = `x${++id}`) => ({ card: card(name, colors), status })
  const reps = (n: number, colors: PoolCard['colors']) => Array.from({ length: n }, () => pick(colors))
  it('counts a gold card for both colours', () => {
    const y = yourColours([pick(['R', 'W'])], () => 0)
    expect(y.counts).toEqual({ R: 1, W: 1 })
    expect(y.colours.length).toBe(2)
  })
  it('leaves out set-aside and late picks', () => {
    const y = yourColours([pick(['R']), pick(['U'], 'aside'), pick(['B'], 'late')], () => 0)
    expect(y.colours).toEqual(['R'])
    expect(y.counted).toBe(1)
    expect(y.notCounted).toBe(2)
  })
  it(`adds the second colour at ${SECOND_COLOUR_SHARE} of the first: R 8 W 2 is R, R 8 W 3 is R-W`, () => {
    expect(yourColours([...reps(8, ['R']), ...reps(2, ['W'])], () => 0).colours).toEqual(['R'])
    expect(yourColours([...reps(8, ['R']), ...reps(3, ['W'])], () => 0).colours).toEqual(['R', 'W'])
  })
  it('breaks a tie by quality, then WUBRG; never three colours', () => {
    const strongW = pick(['W'], 'counted', 'Strong W')
    const y = yourColours([pick(['R']), strongW], (c) => (c.name === 'Strong W' ? 5 : 0))
    expect(y.colours).toEqual(['W', 'R'])
    expect(yourColours([pick(['R']), pick(['W'])], () => 0).colours).toEqual(['W', 'R'])
    const three = yourColours([...reps(6, ['R']), ...reps(5, ['W']), ...reps(5, ['B'])], () => 0)
    expect(three.colours).toEqual(['R', 'W'])
  })
  it('ignores colourless and lands; nothing counted means no colours', () => {
    expect(yourColours([pick([]), { card: card('Land', ['G'], 0, 'land'), status: 'counted' as const }], () => 0).colours).toEqual([])
    expect(yourColours([pick(['R'], 'aside')], () => 0).colours).toEqual([])
  })
})

describe('fit, reasons and labels', () => {
  it('says how a card fits your colours', () => {
    expect(fitOf(card('a', []), ['R'])).toEqual({ kind: 'any', adds: [] })
    expect(fitOf(card('b', ['R']), ['R', 'W'])).toEqual({ kind: 'yours', adds: [] })
    expect(fitOf(card('c', ['G', 'B']), ['R'])).toEqual({ kind: 'adds', adds: ['B', 'G'] })
    expect(fitLabel({ kind: 'yours', adds: [] })).toBe('Yours')
    expect(fitLabel({ kind: 'any', adds: [] })).toBe('Any deck')
    expect(fitLabel({ kind: 'adds', adds: ['B', 'G'] })).toBe('Adds BG')
  })
  it('gives short, honest reasons for the top picks', () => {
    expect(reasonFor({ list: 'overall', rating: { gih: 0.6 } })).toBe('Highest win rate in the pack')
    expect(reasonFor({ list: 'single', rating: { ata: 2 } })).toBe('Picked earliest by 17Lands players')
    expect(reasonFor({ list: 'overall', rating: undefined })).toBe('')
    expect(reasonFor({ list: 'yours', alsoBestOverall: true, yours: ['R'] })).toBe('Also best overall')
    expect(reasonFor({ list: 'yours', alsoBestOverall: false, yours: ['R', 'W'] })).toBe('Best R-W card here')
  })
  it('writes colours as letters', () => {
    expect(colourLetters(['R', 'W'])).toBe('R-W')
    expect(colourLetters([])).toBe('')
  })
})

describe('curve and key', () => {
  it('counts non-land cards by mana value: 0-1 first, 6+ last', () => {
    expect(curveCounts([card('a', ['R'], 0), card('b', ['R'], 1), card('c', ['R'], 3), card('d', ['R'], 9), card('e', ['R'], 2, 'land')])).toEqual([2, 0, 1, 0, 0, 1])
  })
  it('keys a draft by event and first pick (null before any pick)', () => {
    expect(draftKey({ event: 'PremierDraft_FRA_1', picked: [] })).toBeNull()
    expect(draftKey({ event: 'PremierDraft_FRA_1', picked: [42, 7] })).toBe('PremierDraft_FRA_1#42')
  })
  it('adds the first pack to the key when the log showed it, so the same event and first pick drafted twice differ', () => {
    const a = draftKey({ event: 'E', picked: [42], firstPack: [42, 1, 2] })
    const b = draftKey({ event: 'E', picked: [42], firstPack: [42, 3, 4] })
    expect(a).toMatch(/^E#42#/)
    expect(a).not.toBe(b)
    expect(draftKey({ event: 'E', picked: [42], firstPack: [2, 1, 42] })).toBe(a) // order doesn't matter
  })
})

describe('pack size', () => {
  const st = (o: Partial<{ sealed: boolean; packNumber: number; pickNumber: number; pack: number[]; picked: number[] }>) => ({ sealed: false, packNumber: 1, pickNumber: 1, pack: [], picked: [], ...o })
  it('in pack 1: cards left plus picks made', () => {
    expect(packSizeFrom(st({ packNumber: 1, pickNumber: 3, pack: Array(13).fill(1), picked: [1, 2] }))).toBe(15)
  })
  it('opened later: picks made in earlier packs over the packs done (15-card packs, mid pack 2)', () => {
    expect(packSizeFrom(st({ packNumber: 2, pickNumber: 3, pack: Array(13).fill(1), picked: Array(17).fill(1) }))).toBe(15)
    expect(packSizeFrom(st({ packNumber: 3, pickNumber: 1, pack: Array(14).fill(1), picked: Array(28).fill(1) }))).toBe(14)
  })
  it('accepts only a whole number from 8 to 16, and only with a pack on screen', () => {
    expect(packSizeFrom(st({ packNumber: 2, pickNumber: 1, pack: [1], picked: Array(30).fill(1) }))).toBeNull()
    expect(packSizeFrom(st({ packNumber: 3, pickNumber: 2, pack: [1], picked: Array(26).fill(1) }))).toBeNull()
    expect(packSizeFrom(st({ packNumber: 2, pickNumber: 5, pack: [], picked: Array(20).fill(1) }))).toBeNull()
    expect(packSizeFrom(st({ sealed: true }))).toBeNull()
  })
})
