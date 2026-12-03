import { parseManaCost } from '../cards/manaCost'
import { MANA_ORDER, type ManaColor } from '../models'

/** A Limited deck: 40 cards, 17 lands to start; the player can go from 12 to 20. */
export const DECK_SIZE = 40
export const DEFAULT_LANDS = 17
export const MIN_LANDS = 12
export const MAX_LANDS = 20

export const clampLands = (n: number) => Math.max(MIN_LANDS, Math.min(MAX_LANDS, Math.round(n)))
/** Spell slots the land count leaves (23 at 17 lands). */
export const spellSlots = (lands: number) => DECK_SIZE - clampLands(lands)

/**
 * The mana value the curve centers on: 3 at 17 lands, half a mana lower for
 * each land fewer (cheaper cards) and higher for each land more (room for top end).
 */
export const curveCenter = (lands: number) => 3 + (clampLands(lands) - DEFAULT_LANDS) * 0.5

/** How well a card's mana value fits the curve for this land count (0–5). */
export function curveFit(manaValue: number | undefined, lands: number): number {
  if (manaValue == null) return 0
  const center = curveCenter(lands)
  // Expensive cards cost more with few lands: going over the center hurts faster.
  const over = manaValue > center ? (manaValue - center) * (lands < DEFAULT_LANDS ? 1.5 : 1) : center - manaValue
  return Math.max(0, 5 - over)
}

export interface PoolCard {
  grpId: number
  name: string
  colors: ManaColor[]
  manaValue?: number
  manaCost?: string
  type: string
  /** The full type line ("Legendary Creature — Human Knight"), for creature types and legendaries. */
  typeLine?: string
}

/** Colored mana symbols a card asks for, by color (hybrid counts for both; no cost known: its colors once). */
export function pips(card: Pick<PoolCard, 'colors' | 'manaCost'>): Partial<Record<ManaColor, number>> {
  const out: Partial<Record<ManaColor, number>> = {}
  const syms = parseManaCost(card.manaCost)
  if (!syms.length) {
    for (const c of card.colors) out[c] = (out[c] ?? 0) + 1
    return out
  }
  for (const s of syms) {
    if (s.kind === 'colored') for (const c of s.colors) out[c] = (out[c] ?? 0) + 1
    else if (s.kind === 'split') out[s.color] = (out[s.color] ?? 0) + 1
  }
  return out
}

/** The two colors the pool leans to, by colored mana symbols among its nonland cards. */
export function mainColors(pool: PoolCard[]): ManaColor[] {
  const weight = new Map<ManaColor, number>()
  for (const c of pool) {
    if (c.type === 'land') continue
    for (const [col, n] of Object.entries(pips(c)) as [ManaColor, number][]) weight.set(col, (weight.get(col) ?? 0) + n)
  }
  return [...weight].sort((a, b) => b[1] - a[1] || MANA_ORDER.indexOf(a[0]) - MANA_ORDER.indexOf(b[0])).slice(0, 2).map(([c]) => c)
}

const typeBonus = (type: string) => (type === 'creature' ? 2 : type === 'spell' ? 1 : 0)
/** A card's worth for this build: on the curve for the land count, creatures first. */
export const buildScore = (c: PoolCard, lands: number, quality: (c: PoolCard) => number = () => 0) => curveFit(c.manaValue, lands) + typeBonus(c.type) + quality(c) * 1.2

/** Splits basics by the colored symbols of the chosen spells (largest remainder; every color used gets at least one). */
export function splitBasics(spells: PoolCard[], colors: ManaColor[], lands: number): Partial<Record<ManaColor, number>> {
  const n = clampLands(lands)
  if (!colors.length) return {}
  const need = new Map<ManaColor, number>(colors.map((c) => [c, 0]))
  for (const s of spells) for (const [col, k] of Object.entries(pips(s)) as [ManaColor, number][]) if (need.has(col)) need.set(col, need.get(col)! + k)
  let total = [...need.values()].reduce((a, b) => a + b, 0)
  if (total === 0) {
    for (const c of colors) need.set(c, 1)
    total = colors.length
  }
  const raw = colors.map((c) => ({ c, exact: (need.get(c)! / total) * n }))
  const out = raw.map((r) => ({ c: r.c, k: Math.floor(r.exact), rem: r.exact - Math.floor(r.exact) }))
  let left = n - out.reduce((a, r) => a + r.k, 0)
  for (const r of [...out].sort((a, b) => b.rem - a.rem)) {
    if (left <= 0) break
    r.k++
    left--
  }
  // A color the spells use always gets a land, taken from the largest share.
  for (const r of out) {
    if (r.k === 0 && need.get(r.c)! > 0 && n >= colors.length) {
      const big = out.reduce((a, b) => (b.k > a.k ? b : a))
      big.k--
      r.k++
    }
  }
  return Object.fromEntries(out.filter((r) => r.k > 0).map((r) => [r.c, r.k]))
}

export interface Build {
  colors: ManaColor[]
  lands: number
  /** Spell slots for this land count. */
  needed: number
  /** Nonland cards in the build's colors (or colorless). */
  playables: number
  spells: PoolCard[]
  basics: Partial<Record<ManaColor, number>>
  /** Slots still empty (picks so far are short of a full deck). */
  short: number
}

/**
 * The best 40-card build of a pool for a land count: two colors, the top spells, basics split by symbols.
 * `colors` (your counted colours) replaces the pool's main colors when given and not empty.
 */
export function suggestBuild(pool: PoolCard[], lands: number, quality?: (c: PoolCard) => number, colors?: ManaColor[]): Build {
  const n = clampLands(lands)
  const needed = spellSlots(n)
  if (!colors?.length) colors = mainColors(pool)
  const playable = pool.filter((c) => c.type !== 'land' && c.colors.every((x) => colors.includes(x)))
  const spells = [...playable].sort((a, b) => buildScore(b, n, quality) - buildScore(a, n, quality) || (a.manaValue ?? 0) - (b.manaValue ?? 0)).slice(0, needed)
  spells.sort((a, b) => (a.manaValue ?? 0) - (b.manaValue ?? 0) || a.name.localeCompare(b.name))
  return { colors, lands: n, needed, playables: playable.length, spells, basics: splitBasics(spells, colors, n), short: Math.max(0, needed - spells.length) }
}

export const BASIC_NAME: Record<ManaColor, string> = { W: 'Plains', U: 'Island', B: 'Swamp', R: 'Mountain', G: 'Forest' }

/** The build in Arena's import format, basics included. */
export function buildToArena(b: Build): string {
  const counts = new Map<string, number>()
  for (const s of b.spells) counts.set(s.name, (counts.get(s.name) ?? 0) + 1)
  const lines = [...counts].map(([name, k]) => `${k} ${name}`)
  for (const c of MANA_ORDER) if (b.basics[c]) lines.push(`${b.basics[c]} ${BASIC_NAME[c]}`)
  return ['Deck', ...lines].join('\n')
}
