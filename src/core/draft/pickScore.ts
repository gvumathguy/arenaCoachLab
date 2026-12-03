/**
 * The pick score (port of the live app's draft_ranking.dart): every card in the
 * pack gets a 0–100 score from its own quality and from what your picks need:
 * your colours once you're committed, the curve, the creature count, removal
 * while you have little, creature types you collect, no second copy of a
 * legendary, and from pick 11 on how it fits the deck taking shape (gold cards
 * of your pair, shared themes, curve gaps). Pure and fast: no I/O.
 */
import { MANA_ORDER, type ManaColor } from '../models'
import { SCORE_FLOOR, SCORE_SPAN, TAG, deltaPoints, estimateScore, has, themesOf, toPoints, type CardFacts } from './cardFacts'
import type { PoolCard } from './landPlan'
import type { CardRating, SetRatings } from './ratingsAggregate'

export const RANKING = {
  /** What a card in your main colours gains, once you're committed (after `colorsFrom` spells). */
  colorBonus: 0.015,
  colorsFrom: 5,
  /** What a card in neither of your colours loses. */
  offColor: 0.02,
  /** Cards within this of the best score are also a top pick (at most `maxTop`). */
  topBand: 0.01,
  maxTop: 2,
  strongBand: 0.03,
  maxStrong: 3,
  /** The bottom share of the pack is weak. */
  weakShare: 0.4,
  /** A win rate is trusted after this many games; fewer pull it toward the set mean. */
  fullTrust: 200,
  /** Synergy with the picks counts from this many picks on (pick 11). */
  synergyFrom: 10,
} as const

/** A Limited deck's 23 spells by mana value (6 = 6 or more). */
export const CURVE: Record<number, number> = { 1: 1, 2: 6, 3: 5, 4: 4, 5: 3, 6: 2 }
export const DECK_SPELLS = 23
export const CREATURE_SHARE = 0.6
export const WANT_REMOVAL = 3

/**
 * Creatures and spells (Lab; the live app nudges only at the extremes): a 23-spell
 * deck wants about 16 creatures (15 to 17) and 7 noncreature spells (removal,
 * tricks, card draw). The card that fills the bigger gap gains up to `max`, more
 * as the gap grows and as the picks left to fill it run out, scaled by how far
 * the deck has come (`picks` of 23). Capped so it decides between cards of
 * similar quality and never lifts a weak card over a clearly better one.
 */
export const BALANCE = {
  creatures: 16,
  spells: 7,
  /** A Premier or Quick draft: three packs of 14. */
  draftPicks: 42,
  /** About one pick in three from here on is a playable in your colours. */
  playableShare: 1 / 3,
  max: 0.016,
} as const

const slot = (c: Pick<PoolCard, 'manaValue'>) => Math.max(1, Math.min(6, c.manaValue ?? 0))
export const slotLabel = (v: number) => (v >= 6 ? '6+' : `${v}`)

/** A creature's types ("Creature — Human Knight" or the card list's "Creature - Human Knight"), front face only. */
export function subtypes(typeLine?: string): string[] {
  const front = (typeLine ?? '').split(' // ')[0]
  if (!/\bCreature\b/.test(front)) return []
  const m = front.split(/\s[—–-]\s/)[1]
  return m ? m.trim().split(/\s+/).filter(Boolean) : []
}

/** The mean of a set's win rates when drawn (0.55 without any). */
export function ratingsMean(ratings: SetRatings | undefined): number {
  if (!ratings) return 0.55
  let n = 0
  let sum = 0
  for (const r of Object.values(ratings.cards)) {
    if (r.gih == null) continue
    n++
    sum += r.gih
  }
  return n ? sum / n : 0.55
}

const means = new WeakMap<SetRatings, number>()
const meanOf = (ratings: SetRatings) => {
  let m = means.get(ratings)
  if (m == null) means.set(ratings, (m = ratingsMean(ratings)))
  return m
}

export const ratingOf = (ratings: SetRatings | undefined, name: string): CardRating | undefined => ratings?.cards[name] ?? ratings?.cards[name.split(' // ')[0]]

/**
 * A card's own quality on the win-rate scale: its win rate when drawn (17Lands),
 * pulled toward the set's mean when few games are behind it; without one, an
 * estimate from card facts (`estimate: true`), nudged by how early players take
 * the card when the set has pick order only.
 */
export function baseScore(card: PoolCard, ratings: SetRatings | undefined, facts: CardFacts | undefined): { score: number; estimate: boolean } {
  const r = ratingOf(ratings, card.name)
  if (ratings && r?.gih != null) {
    const mean = meanOf(ratings)
    const trust = r.gihGames == null ? 1 : Math.max(0, Math.min(1, r.gihGames / RANKING.fullTrust))
    return { score: mean + (r.gih - mean) * trust, estimate: false }
  }
  let score = estimateScore(card, facts)
  if (r?.ata != null) score += Math.max(-0.03, Math.min(0.03, (7.5 - r.ata) * 0.004))
  return { score, estimate: true }
}

export interface PickContext {
  /** Nonland cards picked. */
  picks: number
  /** Every card taken so far, lands too. */
  taken: number
  /** Your main colours, most picked first (two at most). */
  main: ManaColor[]
  /** `main` in WUBRG order ("WR"). */
  pair: string
  committed: boolean
  /** On-plan creatures, removal and other noncreature spells (every pick until committed). */
  creatures: number
  removal: number
  others: number
  /** On-plan noncreature spells (removal that is a creature counts as a creature here). */
  spells: number
  colorCounts: Partial<Record<ManaColor, number>>
  themes: Record<string, number>
  types: Record<string, number>
  names: Set<string>
  /** Past pick 10: cards are weighed by how they fit the picks too. */
  weighsSynergy: boolean
  mvCount(v: number): number
  /** The curve is short at mana value `v` (6 = 6+) for this far into the draft. */
  isGap(v: number): boolean
}

/**
 * What your picks so far say. `colours`: your colours as the overlay counts them
 * (put ahead of the top colours by count, filled to two); `taken`: picks made, when `picked`
 * holds only the ones that count.
 */
export function pickContext(picked: PoolCard[], facts: (c: PoolCard) => CardFacts | undefined, opts: { colours?: readonly ManaColor[]; taken?: number } = {}): PickContext {
  const count: Partial<Record<ManaColor, number>> = {}
  const mv: Record<number, number> = {}
  const types: Record<string, number> = {}
  const themes: Record<string, number> = {}
  const names = new Set<string>()
  let colored = 0
  let spells = 0
  for (const p of picked) {
    names.add(p.name)
    if (p.type === 'land') continue
    spells++
    if (p.colors.length) colored++
    for (const c of p.colors) count[c] = (count[c] ?? 0) + 1
    const v = slot(p)
    mv[v] = (mv[v] ?? 0) + 1
    if (p.type === 'creature') for (const t of subtypes(p.typeLine)) types[t] = (types[t] ?? 0) + 1
    for (const t of themesOf(facts(p))) themes[t] = (themes[t] ?? 0) + 1
  }
  const ranked = (Object.keys(count) as ManaColor[]).sort((a, b) => count[b]! - count[a]! || MANA_ORDER.indexOf(a) - MANA_ORDER.indexOf(b))
  // The overlay's counted colours first, then the picks' own: one counted colour still has a likely second.
  const main = [...new Set([...(opts.colours ?? []), ...ranked])].slice(0, 2)
  const total = ranked.reduce((t, c) => t + count[c]!, 0)
  const inMain = main.reduce((t, c) => t + (count[c] ?? 0), 0)
  const committed = spells >= RANKING.colorsFrom && colored > 0 && main.length > 0 && inMain / total >= 0.6
  // What the deck has so far: once committed, only the picks that fit the plan.
  let creatures = 0
  let removal = 0
  let others = 0
  let noncreature = 0
  for (const p of picked) {
    if (p.type === 'land' || (committed && !p.colors.every((c) => main.includes(c)))) continue
    const kills = has(facts(p), TAG.removal)
    if (kills) removal++
    if (p.type === 'creature') creatures++
    else {
      noncreature++
      if (!kills) others++
    }
  }
  const taken = opts.taken ?? picked.length
  const mvCount = (v: number) => mv[Math.max(1, Math.min(6, v))] ?? 0
  return {
    picks: spells,
    taken,
    main,
    pair: MANA_ORDER.filter((c) => main.includes(c)).join(''),
    committed,
    creatures,
    removal,
    others,
    spells: noncreature,
    colorCounts: count,
    themes,
    types,
    names,
    weighsSynergy: taken >= RANKING.synergyFrom,
    mvCount,
    isGap: (v) => {
      const want = CURVE[Math.max(1, Math.min(6, v))]
      return mvCount(v) + 2 <= Math.max(1, Math.min(want, Math.round(((want * taken) / 45) * 1.5)))
    },
  }
}

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`

/**
 * Which kind of card the deck needs more, creature or noncreature spell, and by
 * how much (see BALANCE); `by` is 0 when it rounds to no points. `have` says the
 * counts: "you have 14 creatures, 1 removal, 2 other spells".
 */
export function balanceNeed(ctx: PickContext): { creature: boolean; by: number; have: string } {
  const spells = ctx.spells
  const have = `you have ${plural(ctx.creatures, 'creature', 'creatures')}, ${ctx.removal} removal, ${plural(ctx.others, 'other spell', 'other spells')}`
  const deck = ctx.creatures + spells
  const progress = Math.min(1, deck / DECK_SPELLS)
  const left = Math.max(1, (BALANCE.draftPicks - ctx.taken) * BALANCE.playableShare)
  const wantCreatures = Math.min(1, Math.max(0, BALANCE.creatures - ctx.creatures) / left)
  const wantSpells = Math.min(1, Math.max(0, BALANCE.spells - spells) / left)
  const creature = wantCreatures > wantSpells
  const by = BALANCE.max * progress * Math.abs(wantCreatures - wantSpells)
  return { creature, by: deltaPoints(by) >= 1 ? by : 0, have }
}

/** "removal", "a good trick", "card draw": what the card facts can tell of a noncreature spell. */
function spellKind(f: CardFacts | undefined): string {
  if (has(f, TAG.removal)) return 'removal'
  if (has(f, TAG.combatTrick)) return 'a good trick'
  if (has(f, TAG.counter)) return 'a good counterspell'
  if (has(f, TAG.cardAdvantage)) return 'card draw'
  return 'a good spell'
}

export type PickTier = 'top' | 'strong' | 'normal' | 'weak'

export interface PickRank {
  card: PoolCard
  /** The win-rate-like score everything is added up on. */
  score: number
  /** The recommendation, 0–100. */
  pickScore: number
  /** The card's own quality before your picks, 0–100. */
  quality: number
  /** No win rate behind `quality`: it is an estimate from card facts. */
  estimate: boolean
  /** What your picks added or took away, largest first. */
  adjustments: { reason: string; by: number }[]
  /** The same reasons in words, strongest first. */
  reasons: string[]
  tier: PickTier
}

export interface RankInputs {
  /** A card's own quality on the win-rate scale. */
  base(c: PoolCard): number
  facts(c: PoolCard): CardFacts | undefined
  /** `base` is an estimate for this card. */
  estimate?(c: PoolCard): boolean
  colours?: readonly ManaColor[]
  taken?: number
}

/** `pack` ranked best first for a player who has `picked` (the picks that count). */
export function rankPicks(pack: PoolCard[], picked: PoolCard[], inputs: RankInputs): PickRank[] {
  const ctx = pickContext(picked, inputs.facts, inputs)
  const progress = Math.max(0, Math.min(1, ctx.picks / DECK_SPELLS))
  const balance = balanceNeed(ctx)
  const scored = pack.map((card): PickRank => {
    const base = inputs.base(card)
    let score = base
    const adjustments: { reason: string; by: number }[] = []
    const adjust = (by: number, reason: string) => {
      score += by
      adjustments.push({ reason, by })
    }
    const land = card.type === 'land'
    const creature = card.type === 'creature'
    const f = inputs.facts(card)
    const onColour = card.colors.every((c) => ctx.main.includes(c))
    if (ctx.committed && !land) {
      if (onColour) adjust(RANKING.colorBonus, card.colors.length ? `On colour (${ctx.pair})` : 'Colourless: fits any deck')
      else if (!card.colors.some((c) => ctx.main.includes(c))) {
        // Past pick 10 your plan is set: off colour loses more.
        if (ctx.weighsSynergy) adjust(-RANKING.offColor - 0.012, `Off your ${ctx.pair} plan`)
        else adjust(-RANKING.offColor, 'Off colour')
      }
    }
    if (!land && ctx.picks >= 3) {
      const v = slot(card)
      // (Past pick 10 the synergy check weighs the curve instead.)
      if (!ctx.weighsSynergy && ctx.mvCount(v) + 0.5 < CURVE[v] * progress) adjust(0.006, `fills ${slotLabel(v)}-drop`)
      if (creature) {
        const shared = subtypes(card.typeLine).find((t) => (ctx.types[t] ?? 0) >= 2)
        if (shared) adjust(0.004, `synergy: ${shared}`)
      }
    }
    // Once committed, only cards your colours can play fill the deck's creatures or spells.
    const balanceBy = !land && balance.by && creature === balance.creature && (!ctx.committed || onColour) ? balance.by : 0
    if (balanceBy) adjust(balanceBy, `${balance.have}: ${creature ? 'a good creature' : spellKind(f)} helps more now`)
    if (has(f, TAG.removal) && ctx.removal < WANT_REMOVAL) {
      // A removal spell the balance already lifts: the two together stay within BALANCE.max.
      const by = !creature && balanceBy ? Math.min(0.008, BALANCE.max - balanceBy) : 0.008
      if (by > 0) adjust(by, `removal (you have ${ctx.removal})`)
    }
    if (/\bLegendary\b/.test(card.typeLine ?? '') && ctx.names.has(card.name)) adjust(-0.03, 'already have one')
    if (ctx.weighsSynergy && !land) {
      if (ctx.committed && card.colors.length === 2 && onColour) adjust(0.012, `fits your ${ctx.pair} deck`)
      const shared = themesOf(f)
        .filter((t) => (ctx.themes[t] ?? 0) >= 2)
        .sort((a, b) => ctx.themes[b] - ctx.themes[a])
      if (shared.length) adjust(Math.min(0.015, 0.006 * shared.length), `synergy: ${shared[0]} (${ctx.themes[shared[0]]} of your cards)`)
      const v = slot(card)
      const have = ctx.mvCount(v)
      if (ctx.isGap(v)) adjust(0.006, `fills ${slotLabel(v)}-drop gap`)
      else if (have >= CURVE[v]) adjust(-0.008, `${slotLabel(v)}-drops full (${have})`)
    }
    adjustments.sort((a, b) => Math.abs(b.by) - Math.abs(a.by))
    return { card, score, pickScore: toPoints(score), quality: toPoints(base), estimate: inputs.estimate?.(card) ?? false, adjustments, reasons: adjustments.map((a) => a.reason), tier: 'normal' }
  })
  scored.sort((a, b) => b.score - a.score || a.card.name.localeCompare(b.card.name))
  if (!scored.length) return scored
  const best = scored[0].score
  const weakFrom = Math.ceil(scored.length * (1 - RANKING.weakShare))
  scored.forEach((c, i) => {
    c.tier = i < RANKING.maxTop && c.score >= best - RANKING.topBand ? 'top' : i < RANKING.maxTop + RANKING.maxStrong && c.score >= best - RANKING.strongBand ? 'strong' : i >= weakFrom ? 'weak' : 'normal'
  })
  return scored
}

export interface BreakdownLine {
  label: string
  points: number
  /** An adjustment (shown with + or −); false for the card's own quality. */
  signed: boolean
}

/** A score on the win-rate scale in unrounded, unclamped points. */
const rawPoints = (score: number) => ((score - SCORE_FLOOR) / SCORE_SPAN) * 100

/** Rounds `parts` to whole numbers that add up to `target` (largest remainder first). */
function roundTo(parts: number[], target: number): number[] {
  const out = parts.map(Math.floor)
  let k = target - out.reduce((t, x) => t + x, 0)
  const byFraction = parts.map((x, i) => [x - Math.floor(x), i] as const).sort((a, b) => b[0] - a[0] || a[1] - b[1])
  for (let j = 0; k > 0; j = (j + 1) % parts.length, k--) out[byFraction[j][1]]++
  for (let j = parts.length - 1; k < 0; j = (j - 1 + parts.length) % parts.length, k++) out[byFraction[j][1]]--
  return out
}

/**
 * The pick score taken apart: the card's own quality, then what your picks
 * changed (in points; negative = took away). The points are rounded so they add
 * up to the score before it is held to 0–100; when it is, a last line says so
 * ("Capped at 100"), so the lines always add up to the pick score shown.
 */
export function breakdownOf(r: PickRank): BreakdownLine[] {
  const base = r.score - r.adjustments.reduce((t, a) => t + a.by, 0)
  const total = Math.round(rawPoints(r.score))
  const [quality, ...points] = roundTo([rawPoints(base), ...r.adjustments.map((a) => (a.by / SCORE_SPAN) * 100)], total)
  const lines: BreakdownLine[] = [{ label: 'Card quality', points: quality, signed: false }, ...r.adjustments.map((a, i) => ({ label: a.reason, points: points[i], signed: true }))]
  const shown = Math.max(0, Math.min(100, total))
  if (shown !== total) lines.push({ label: shown === 100 ? 'Capped at 100' : 'Held at 0', points: shown - total, signed: true })
  return lines
}

/** "Card quality 60 · On colour (WU) +7 · 3-drops full (8) −4". */
export const breakdownText = (r: PickRank) =>
  breakdownOf(r)
    .map((l) => (l.signed ? `${l.label} ${l.points < 0 ? '−' : '+'}${Math.abs(l.points)}` : `${l.label} ${l.points}`))
    .join(' · ')
