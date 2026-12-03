/**
 * The pick score and the deck builder on a real set: Reality Fracture (FRA)
 * from the shipped 17Lands ratings, the bundled card list and the card facts.
 * A seeded draft picks the top card of each pack; the builds and the
 * creature/spell balance are checked on what it drafts.
 */
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import type { ManaColor } from '../models'
import { cardType } from '../cards/cardInfo'
import { TAG, has, lookupFacts, type CardFacts, type FactRow } from './cardFacts'
import { buildDecks, type SuggestedDeck } from './deckBuilder'
import type { PoolCard } from './landPlan'
import { baseScore, rankPicks, ratingsMean } from './pickScore'
import type { SetRatings } from './ratingsAggregate'

const read = <T,>(path: string): T => JSON.parse(readFileSync(join(process.cwd(), 'public/data', path), 'utf8')) as T
const ratings = read<SetRatings>('ratings/FRA.json')
const factRows = read<{ cards: Record<string, FactRow> }>('facts.json').cards
const costs = read<Record<string, string>>('mana_costs.json')
const byName = new Map<string, [string, string, number, string]>()
for (const row of Object.values(read<Record<string, [string, string, number, string]>>('cards.json'))) if (!byName.has(row[0])) byName.set(row[0], row)

let nextId = 1
const toCard = (name: string): PoolCard => {
  const [, typeLine, manaValue, colors] = byName.get(name) ?? byName.get(name.split(' // ')[0])!
  return { grpId: nextId++, name, typeLine, manaValue, manaCost: costs[name], colors: colors.split('').filter(Boolean) as ManaColor[], type: cardType(typeLine) }
}
const facts = (c: PoolCard): CardFacts | undefined => lookupFacts(factRows, c.name)
const base = (c: PoolCard) => baseScore(c, ratings, facts(c)).score
const mean = ratingsMean(ratings)
const SET = Object.keys(ratings.cards).filter((n) => byName.has(n) || byName.has(n.split(' // ')[0])).map(toCard).filter((c) => c.type !== 'land')

/** A small seeded generator, so the draft is the same every run. */
function seeded(seed: number) {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

/** Three packs of 14, the top-scored card taken each time; the picks after `upTo` picks. */
function draft(seed: number, upTo: number): PoolCard[] {
  const rnd = seeded(seed)
  const picked: PoolCard[] = []
  for (let n = 0; n < upTo; n++) {
    const size = 14 - (n % 14)
    const pack = Array.from({ length: size }, () => ({ ...SET[Math.floor(rnd() * SET.length)], grpId: nextId++ }))
    const [top] = rankPicks(pack, picked, { base, facts, taken: picked.length })
    picked.push(top.card)
  }
  return picked
}

const decksOf = (pool: PoolCard[]) => buildDecks(pool, { rated: base, mean, facts, lands: 17 })
const hasFixing = (pool: PoolCard[]) => pool.some((c) => has(facts(c), TAG.fixing))

function expectCastable(d: SuggestedDeck, pool: PoolCard[]) {
  expect(d.needed).toBe(23)
  expect(d.spells.length + d.short).toBe(23)
  expect(Object.values(d.basics).reduce((a, b) => a + b, 0)).toBe(17)
  expect(d.colors.length).toBeLessThanOrEqual(3)
  expect(d.spells.every((c) => c.colors.every((x) => d.colors.includes(x)))).toBe(true)
  if (d.splash.length) expect(hasFixing(pool)).toBe(true)
  expect(new Set(d.splash.flatMap((c) => c.colors.filter((x) => !d.title.slice(0, 2).includes(x)))).size).toBeLessThanOrEqual(1)
}

describe('a seeded FRA draft', () => {
  it('has the set to draft from (ratings, card list and facts agree)', () => {
    expect(SET.length).toBeGreaterThan(200)
    expect(SET.filter((c) => facts(c)).length / SET.length).toBeGreaterThan(0.9)
  })

  for (const seed of [1, 2, 3]) {
    it(`seed ${seed}: at pick 20 the builds are castable (at most three colours, a splash only with fixing), short where the pool is`, () => {
      const pool = draft(seed, 20)
      const decks = decksOf(pool)
      expect(decks.length).toBeGreaterThan(0)
      for (const d of decks) expectCastable(d, pool)
    })

    it(`seed ${seed}: at pick 42 the best build is 23 spells and 17 lands`, () => {
      const pool = draft(seed, 42)
      const decks = decksOf(pool)
      expect(decks.length).toBeGreaterThan(0)
      expect(decks[0].spells).toHaveLength(23)
      for (const d of decks) expectCastable(d, pool)
    })
  }
})

describe('creatures and spells on real cards', () => {
  // A colour with removal spells and creatures in the set.
  const colour: ManaColor = (['W', 'U', 'B', 'R', 'G'] as ManaColor[]).find((c) => SET.some((x) => x.colors.join('') === c && x.type === 'spell' && has(facts(x), TAG.removal)))!
  const mono = SET.filter((c) => c.colors.join('') === colour)
  const creatures = mono.filter((c) => c.type === 'creature')
  const removal = mono.filter((c) => c.type === 'spell' && has(facts(c), TAG.removal))
  /** Pack 3, pick 8: 23 creatures and 3 removal in your colour (removal gets no bonus of its own). */
  const latePool = (without = '') => {
    // (Without the card in the pack: a second copy of a legendary loses for its own reason.)
    const bodies = creatures.filter((c) => c.name !== without)
    return [...Array.from({ length: 23 }, (_, i) => ({ ...bodies[i % bodies.length], grpId: nextId++ })), ...Array.from({ length: 3 }, (_, i) => ({ ...removal[i % removal.length], grpId: nextId++ }))]
  }

  it('a late, creature-heavy pool lifts a removal spell over a creature of about the same quality', () => {
    // The closest pair by card quality.
    let best: [PoolCard, PoolCard] | null = null
    for (const k of removal) for (const c of creatures) if (!best || Math.abs(base(k) - base(c)) < Math.abs(base(best[0]) - base(best[1]))) best = [k, c]
    const [kill, body] = best!
    expect(Math.abs(base(kill) - base(body))).toBeLessThan(0.004)
    const r = rankPicks([{ ...body, grpId: nextId++ }, { ...kill, grpId: nextId++ }], latePool(body.name), { base, facts, taken: 36 })
    expect(r[0].card.name).toBe(kill.name)
    expect(r[0].reasons.some((x) => /removal helps more now/.test(x))).toBe(true)
  })

  it('a clearly better creature (9 or more points) still wins', () => {
    const kill = [...removal].sort((a, b) => base(a) - base(b))[0]
    const better = creatures.filter((c) => base(c) - base(kill) >= (9 * 0.21) / 100)
    expect(better.length).toBeGreaterThan(0)
    for (const c of better) {
      const r = rankPicks([{ ...c, grpId: nextId++ }, { ...kill, grpId: nextId++ }], latePool(c.name), { base, facts, taken: 36 })
      expect(r[0].card.name).toBe(c.name)
    }
  })
})
