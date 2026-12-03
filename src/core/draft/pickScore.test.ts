import { describe, expect, it } from 'vitest'
import { SCORE_SPAN, TAG, factsFromRow, type CardFacts } from './cardFacts'
import type { PoolCard } from './landPlan'
import type { ManaColor } from '../models'
import type { SetRatings } from './ratingsAggregate'
import { BALANCE, baseScore, breakdownOf, pickContext, rankPicks, ratingsMean, type PickRank } from './pickScore'

let next = 1
const card = (name: string, colors: string, manaValue: number, typeLine = 'Creature'): PoolCard => ({
  grpId: next++,
  name,
  colors: colors.split('').filter(Boolean) as ManaColor[],
  manaValue,
  typeLine,
  type: /Land/.test(typeLine) ? 'land' : /Creature/.test(typeLine) ? 'creature' : 'spell',
})
const many = (n: number, colors: string, mv: number, typeLine?: string) => Array.from({ length: n }, (_, i) => card(`${colors}${mv}-${i}-${next}`, colors, mv, typeLine))
const flat = () => 0.55
const noFacts = () => undefined
const facts = (by: Record<string, CardFacts>) => (c: PoolCard) => by[c.name]

describe('baseScore', () => {
  const ratings = { set: 'TST', baseline: 0.55, cards: { Good: { gih: 0.63, gihGames: 5000 }, Thin: { gih: 0.63, gihGames: 50 }, Early: { ata: 2.5 }, Late: { ata: 12 } } } as unknown as SetRatings
  it('uses the win rate when drawn, pulled toward the set mean when few games are behind it', () => {
    const mean = ratingsMean(ratings)
    expect(mean).toBeCloseTo(0.63, 5)
    const r2 = { ...ratings, cards: { ...ratings.cards, Low: { gih: 0.5, gihGames: 5000 } } } as SetRatings
    const m2 = ratingsMean(r2)
    expect(baseScore(card('Good', 'W', 2), r2, undefined)).toEqual({ score: expect.closeTo(0.63, 5), estimate: false })
    const thin = baseScore(card('Thin', 'W', 2), r2, undefined)
    expect(thin.score).toBeCloseTo(m2 + (0.63 - m2) * 0.25, 5)
    expect(thin.estimate).toBe(false)
  })
  it('without a win rate it estimates from card facts, nudged by how early players take it', () => {
    const plain = baseScore(card('Nobody', 'W', 2), undefined, undefined)
    expect(plain).toEqual({ score: expect.closeTo(0.546, 3), estimate: true })
    const early = baseScore(card('Early', 'W', 2), ratings, undefined)
    const late = baseScore(card('Late', 'W', 2), ratings, undefined)
    expect(early.estimate).toBe(true)
    expect(early.score).toBeGreaterThan(plain.score)
    expect(late.score).toBeLessThan(plain.score)
    const rare = baseScore(card('Nobody', 'W', 2), undefined, factsFromRow([2, TAG.removal | TAG.text]))
    expect(rare.score).toBeGreaterThan(plain.score + 0.05)
  })
})

describe('pickContext', () => {
  it('commits to the top two colours after five spells when they hold most of the picks', () => {
    const early = pickContext([...many(2, 'W', 2), ...many(2, 'U', 3)], noFacts)
    expect(early.committed).toBe(false)
    const ctx = pickContext([...many(3, 'W', 2), ...many(2, 'U', 3), card('Stray', 'G', 4)], noFacts)
    expect(ctx.committed).toBe(true)
    expect(ctx.pair).toBe('WU')
    // Once committed, only on-plan picks count toward creatures and spells (the green stray doesn't).
    expect(ctx.creatures).toBe(5)
    expect(ctx.mvCount(2)).toBe(3)
    const spread = pickContext([card('a', 'W', 2), card('b', 'U', 2), card('c', 'B', 2), card('d', 'R', 2), card('e', 'G', 2)], noFacts)
    expect(spread.committed).toBe(false)
  })
  it('puts the colours it is given (the pop-up\'s counted colours) first, and fills to two from the picks', () => {
    const ctx = pickContext([...many(4, 'R', 2), ...many(2, 'W', 3)], noFacts, { colours: ['R'] })
    expect(ctx.main).toEqual(['R', 'W'])
    expect(ctx.committed).toBe(true)
    const given = pickContext([...many(4, 'R', 2), ...many(2, 'W', 3), card('g', 'G', 2)], noFacts, { colours: ['G', 'R'] })
    expect(given.main).toEqual(['G', 'R'])
  })
  it('with one counted colour, the likely second colour is not off colour (6 R + 2 W at pick 13)', () => {
    const picked = [...many(6, 'R', 2), ...many(2, 'W', 3)]
    const r = rankPicks([card('White', 'W', 3), card('Red', 'R', 3)], picked, { base: flat, facts: noFacts, colours: ['R'], taken: 12 })
    const by = Object.fromEntries(r.map((x) => [x.card.name, x]))
    expect(by.White.reasons.join()).not.toMatch(/off/i)
    expect(Math.abs(by.White.pickScore - by.Red.pickScore)).toBeLessThanOrEqual(1)
  })
  it('counts removal from card facts and marks a short curve slot', () => {
    const bolt = card('Bolt', 'R', 1, 'Instant')
    const picks = [bolt, ...many(8, 'R', 4), ...many(6, 'R', 5)]
    const ctx = pickContext(picks, facts({ Bolt: factsFromRow([0, TAG.removal | TAG.text]) }))
    expect(ctx.removal).toBe(1)
    expect(ctx.isGap(2)).toBe(true)
    expect(ctx.isGap(4)).toBe(false)
  })
})

describe('creatures and spells', () => {
  const bolt = factsFromRow([0, TAG.removal | TAG.text])
  const trick = factsFromRow([0, TAG.combatTrick | TAG.text])
  /** `n` white creatures over the curve, then `spells` white sorceries, as the picks that count. */
  const pool = (n: number, spells = 0) => [...Array.from({ length: n }, (_, i) => card(`Body ${i}-${next}`, 'W', [2, 3, 4, 2, 3, 5][i % 6])), ...many(spells, 'W', 3, 'Sorcery')]
  const removalPicks = (k: number) => Array.from({ length: k }, (_, i) => card(`Kill ${i}`, 'W', 2, 'Instant'))
  const factsWith = (extra: Record<string, CardFacts> = {}) => (c: PoolCard) => (/^Kill /.test(c.name) ? bolt : extra[c.name])

  it('counts creatures, removal and other spells from the on-plan picks', () => {
    const ctx = pickContext([...pool(14, 2), ...removalPicks(1), card('Stray', 'B', 2, 'Instant')], factsWith(), { colours: ['W', 'U'] })
    expect([ctx.creatures, ctx.removal, ctx.others]).toEqual([14, 1, 2])
  })

  it('late in the draft, an all-creature pool lifts a comparable removal spell or trick over a comparable creature', () => {
    // Pack 3, pick 8: 26 picks, 23 of them creatures and 3 removal (so removal has no bonus of its own).
    const picked = [...pool(23), ...removalPicks(3)]
    const pack = [card('Soldier', 'W', 3), card('Smite', 'W', 3, 'Instant'), card('Brace', 'W', 3, 'Instant')]
    const r = rankPicks(pack, picked, { base: flat, facts: factsWith({ Smite: bolt, Brace: trick }), taken: 36 })
    const by = Object.fromEntries(r.map((x) => [x.card.name, x]))
    expect(by.Smite.score).toBeGreaterThan(by.Soldier.score + 0.01)
    expect(by.Brace.score).toBeGreaterThan(by.Soldier.score + 0.01)
    expect(r.at(-1)!.card.name).toBe('Soldier')
    expect(by.Smite.reasons).toContain('you have 23 creatures, 3 removal, 0 other spells: removal helps more now')
    expect(by.Brace.reasons).toContain('you have 23 creatures, 3 removal, 0 other spells: a good trick helps more now')
  })

  it('early in the draft the effect is small', () => {
    const r = rankPicks([card('Soldier', 'W', 3), card('Brace', 'W', 3, 'Instant')], pool(4), { base: flat, facts: factsWith({ Brace: trick }), taken: 4 })
    const [a, b] = r
    expect(Math.abs(a.score - b.score)).toBeLessThan(0.003)
  })

  it('never lifts a spell over a clearly stronger creature (the nudge is capped)', () => {
    const picked = pool(30)
    const pack = [card('Champion', 'W', 3), card('Smite', 'W', 3, 'Instant')]
    // Nine points of card quality apart, with the balance at its strongest (no spells, two picks left);
    // Smite also wants removal's own bonus (no removal yet), but the two together stay under BALANCE.max.
    const base = (c: PoolCard) => (c.name === 'Champion' ? 0.55 + (9 * SCORE_SPAN) / 100 : 0.55)
    const r = rankPicks(pack, picked, { base, facts: factsWith({ Smite: bolt }), taken: 40 })
    expect(r[0].card.name).toBe('Champion')
    const smite = r.find((x) => x.card.name === 'Smite')!
    const lift = smite.adjustments.filter((a) => /helps more now|^removal/.test(a.reason)).reduce((t, a) => t + a.by, 0)
    expect(lift).toBeLessThanOrEqual(BALANCE.max + 1e-9)
  })

  it('a pool of spells wants creatures, said plainly', () => {
    const picked = [...pool(4, 12), ...removalPicks(3)]
    const r = rankPicks([card('Soldier', 'W', 3), card('Ponder', 'W', 3, 'Sorcery')], picked, { base: flat, facts: factsWith(), taken: 32 })
    expect(r[0].card.name).toBe('Soldier')
    expect(r[0].reasons).toContain('you have 4 creatures, 3 removal, 12 other spells: a good creature helps more now')
  })
})

describe('creatures and spells, once committed', () => {
  it('gives the balance nudge only to cards in your colours', () => {
    const picked = [...many(4, 'W', 3, 'Sorcery'), ...many(8, 'W', 3, 'Instant'), ...many(4, 'U', 2)]
    const r = rankPicks([card('Ours', 'W', 3), card('Far', 'G', 3)], picked, { base: flat, facts: noFacts, taken: 30 })
    const by = Object.fromEntries(r.map((x) => [x.card.name, x]))
    expect(by.Ours.reasons.join()).toMatch(/creature helps more now/)
    expect(by.Far.reasons.join()).not.toMatch(/helps more now/)
    expect(by.Far.reasons).toContain('Off your WU plan')
  })
})

describe('rankPicks', () => {
  it('gives every card a 0 to 100 pick score, best first, with the best one or two on top and the bottom 40% weak', () => {
    const pack = [card('Bomb', 'W', 4), card('Fine', 'W', 3), card('Meh', 'U', 3), card('Bad', 'B', 7), card('Worse', 'G', 7)]
    const base = (c: PoolCard) => ({ Bomb: 0.66, Fine: 0.57, Meh: 0.55, Bad: 0.5, Worse: 0.45 })[c.name] ?? 0.55
    const r = rankPicks(pack, [], { base, facts: noFacts })
    expect(r.map((x) => x.card.name)).toEqual(['Bomb', 'Fine', 'Meh', 'Bad', 'Worse'])
    expect(r.map((x) => x.pickScore)).toEqual([100, 57, 48, 24, 0])
    expect(r.map((x) => x.tier)).toEqual(['top', 'normal', 'normal', 'weak', 'weak'])
    expect(r[0].quality).toBe(100)
    expect(r[0].adjustments).toEqual([])
  })

  it('on colour gains and off colour loses once committed; colourless fits any deck', () => {
    const picked = [...many(3, 'W', 2), card('Four', 'W', 4), ...many(2, 'U', 3)]
    const pack = [card('Mine', 'W', 4), card('Theirs', 'B', 4), card('Rock', '', 4, 'Artifact'), card('Split', 'WB', 4)]
    const r = rankPicks(pack, picked, { base: flat, facts: noFacts })
    const by = Object.fromEntries(r.map((x) => [x.card.name, x]))
    expect(by.Mine.reasons).toContain('On colour (WU)')
    expect(by.Rock.reasons).toContain('Colourless: fits any deck')
    expect(by.Theirs.reasons).toContain('Off colour')
    expect(by.Split.reasons.join()).not.toMatch(/colour/i)
    expect(by.Mine.score).toBeCloseTo(0.55 + 0.015, 5)
    expect(by.Theirs.score).toBeCloseTo(0.55 - 0.02, 5)
    expect(r[0].card.name === 'Mine' || r[0].card.name === 'Rock').toBe(true)
    expect(r.at(-1)!.card.name).toBe('Theirs')
  })

  it('weighs the curve, the creature count and removal', () => {
    // Three spells picked, none of them creatures or two-drops.
    const picked = many(3, 'R', 4, 'Sorcery')
    const two = card('Two', 'R', 2)
    const spell = card('Spell', 'R', 4, 'Instant')
    const bolt = card('Bolt', 'R', 4, 'Instant')
    const r = rankPicks([two, spell, bolt], picked, { base: flat, facts: facts({ Bolt: factsFromRow([0, TAG.removal | TAG.text]) }) })
    const by = Object.fromEntries(r.map((x) => [x.card.name, x]))
    expect(by.Two.reasons).toContain('fills 2-drop')
    expect(by.Bolt.reasons).toContain('removal (you have 0)')
    expect(by.Spell.reasons).toEqual([])
    // Three picks in: the creature need is only a nudge (a point at most), so removal still leads.
    expect(r.map((x) => x.card.name)).toEqual(['Bolt', 'Two', 'Spell'])
    expect(by.Two.adjustments.find((a) => /creature helps more now/.test(a.reason))?.by ?? 0).toBeLessThan(0.003)
  })
  it('rewards a creature type you collect and refuses a second copy of a legendary', () => {
    const picked = [...many(2, 'W', 2, 'Creature — Human Knight'), card('Bystander', 'W', 3, 'Creature — Bird'), card('Old King', 'W', 4, 'Legendary Creature — Human Noble')]
    const again = { ...card('Old King', 'W', 4, 'Legendary Creature — Human Noble') }
    const r = rankPicks([card('Squire', 'W', 3, 'Creature - Knight'), again], picked, { base: flat, facts: noFacts })
    const by = Object.fromEntries(r.map((x) => [x.card.name, x]))
    expect(by.Squire.reasons).toContain('synergy: Knight')
    expect(by['Old King'].reasons[0]).toBe('already have one')
    expect(by['Old King'].score).toBeLessThan(by.Squire.score)
  })

  it('from pick 11 it weighs synergy: gold cards of your pair, shared themes, curve gaps and full slots', () => {
    const tokens = factsFromRow([0, TAG.tokens | TAG.text])
    const makers = many(2, 'W', 3).map((c) => ({ ...c, name: `Maker ${c.grpId}` }))
    const picked = [...makers, ...many(6, 'W', 3), ...many(4, 'U', 4)]
    const byName: Record<string, CardFacts> = { 'Rally': tokens }
    for (const m of makers) byName[m.name] = tokens
    const pack = [card('Gold', 'WU', 5), card('Rally', 'W', 5, 'Sorcery'), card('Third', 'W', 3), card('Cheap', 'U', 2), card('Far', 'G', 5)]
    const r = rankPicks(pack, picked, { base: flat, facts: facts(byName) })
    const by = Object.fromEntries(r.map((x) => [x.card.name, x]))
    expect(by.Gold.reasons).toContain('fits your WU deck')
    expect(by.Rally.reasons).toContain('synergy: go-wide tokens (2 of your cards)')
    expect(by.Third.reasons).toContain('3-drops full (8)')
    expect(by.Cheap.reasons).toContain('fills 2-drop gap')
    expect(by.Far.reasons).toContain('Off your WU plan')
    expect(by.Far.score).toBeCloseTo(0.55 - 0.032, 5)
  })

  it('the breakdown lists card quality and what your picks changed, in points', () => {
    const picked = [...many(4, 'W', 2), ...many(2, 'U', 3)]
    const [r] = rankPicks([card('Mine', 'W', 4)], picked, { base: () => 0.576, facts: noFacts })
    expect(breakdownOf(r)).toEqual([
      { label: 'Card quality', points: 60, signed: false },
      { label: 'On colour (WU)', points: 7, signed: true },
      { label: 'fills 4-drop', points: 3, signed: true },
    ])
    expect(r.pickScore).toBe(70)
  })

  it('the shown points always add up to the pick score, with a cap line when it clamps', () => {
    const sum = (r: PickRank) => breakdownOf(r).reduce((t, l) => t + l.points, 0)
    // A great card on colour: quality alone is past 100, so the breakdown says it was capped.
    const picked = [...many(4, 'W', 2), ...many(2, 'U', 3)]
    const [top] = rankPicks([card('Bomb', 'W', 4)], picked, { base: () => 0.67, facts: noFacts })
    const lines = breakdownOf(top)
    expect(top.pickScore).toBe(100)
    expect(lines.at(-1)).toEqual({ label: 'Capped at 100', points: expect.any(Number), signed: true })
    expect(sum(top)).toBe(100)
    // Many small adjustments that round up one by one: the parts still add up.
    const tokens = factsFromRow([0, TAG.tokens | TAG.removal | TAG.text])
    const pool = [...many(3, 'W', 3, 'Creature — Human'), ...many(4, 'W', 2), ...many(4, 'U', 4)].map((c) => ({ ...c, name: `T ${c.grpId}` }))
    const fx = (c: PoolCard) => (c.name.startsWith('T ') || c.name.startsWith('P ') ? tokens : undefined)
    for (let i = 0; i < 40; i++) {
      const pack = [card(`P ${i}`, i % 3 ? 'W' : 'G', 1 + (i % 6), i % 2 ? 'Creature — Human' : 'Instant')]
      const [r] = rankPicks(pack, pool, { base: () => 0.4 + i * 0.008, facts: fx, taken: 11 + i })
      expect(sum(r)).toBe(r.pickScore)
    }
  })
})
