/**
 * Suggested Limited decks from a draft pool (port of the live app's
 * deck_builder.dart): the best few builds, one per colour pair, each built by
 * BREAD (Bombs, Removal, Evasion, Aggressive creatures, then the rest) onto a
 * target curve. A third colour comes only with fixing in the pool: a splash of
 * a bomb or removal, or up to four cards when the pair is short. Sideboard
 * picks and the deck's plan in plain words. Built locally, no AI. The land
 * count is the player's (17 to start), as in the Lab's build.
 */
import { MANA_ORDER, type ManaColor } from '../models'
import { TAG, has, isBomb, type CardFacts } from './cardFacts'
import { BASIC_NAME, DEFAULT_LANDS, clampLands, pips, spellSlots, type Build, type PoolCard } from './landPlan'
import { subtypes } from './pickScore'

export type BreadRole = 'bomb' | 'removal' | 'evasion' | 'aggressive' | 'filler'
export type DeckStyle = 'aggro' | 'midrange' | 'control'

/** Fewer spells picked than this: too early to suggest a deck. */
export const MIN_SPELLS = 15
/** The curve a deck aims for, by mana value (6 = 6 or more): at least, at most. Removal isn't counted (it's always played). */
export const CURVE_MIN: Record<number, number> = { 1: 0, 2: 5, 3: 4, 4: 3, 5: 2, 6: 0 }
export const CURVE_MAX: Record<number, number> = { 1: 2, 2: 7, 3: 6, 4: 4, 5: 3, 6: 2 }
/** Creatures a 23-spell deck aims for (scaled with the spell count). */
export const MIN_CREATURES = 15
export const MAX_CREATURES = 17
export const SIDEBOARD_SIZE = 8

const COLOR_NAMES: Record<ManaColor, string> = { W: 'White', U: 'Blue', B: 'Black', R: 'Red', G: 'Green' }

export interface SuggestedDeck extends Build {
  /** The two main colours, and a splash after a plus: "WU", "WU+R". */
  title: string
  /** "White-Blue midrange". */
  name: string
  style: DeckStyle
  /** One line: "WU: 16 creatures, 4 removal, 3 evasive, curve 2.9". */
  why: string
  score: number
  /** The pool's other playable cards worth knowing, the pair's own first. */
  sideboard: PoolCard[]
  /** Cards outside the two main colours. */
  splash: PoolCard[]
  /** How the deck works: [heading, text]. Names only cards in it. */
  synopsis: [string, string][]
  /** When the curve is low enough to play one land fewer. */
  landHint?: string
}

export interface DeckInputs {
  /** A card's own quality on the win-rate scale (pickScore.baseScore). */
  rated(c: PoolCard): number
  /** The set's mean on that scale (0.55 without ratings). */
  mean: number
  facts(c: PoolCard): CardFacts | undefined
  /** Lands in the build (17 to start). */
  lands?: number
  /** Builds to give (three). */
  count?: number
}

const slot = (c: PoolCard) => Math.max(1, Math.min(6, c.manaValue ?? 0))
const mvOf = (c: PoolCard) => c.manaValue ?? 0
const isCreature = (c: PoolCard) => c.type === 'creature'

/** "A", "A and B", "A, B and C". */
function listNames(names: Iterable<string>): string {
  const l = [...new Set(names)]
  return l.length <= 1 ? l.join('') : `${l.slice(0, -1).join(', ')} and ${l[l.length - 1]}`
}
const verb = (names: string[], one: string, many: string) => (names.length === 1 ? one : many)

/** The best few decks from `pool`, best first: one per colour pair with enough playables. */
export function buildDecks(pool: PoolCard[], inputs: DeckInputs): SuggestedDeck[] {
  const { mean } = inputs
  const landCount = clampLands(inputs.lands ?? DEFAULT_LANDS)
  const size = spellSlots(landCount)
  const scale = size / 23
  const minCreatures = Math.round(MIN_CREATURES * scale)
  const maxCreatures = Math.round(MAX_CREATURES * scale)

  const ratedOf = new Map<PoolCard, number>()
  const rated = (c: PoolCard) => {
    let v = ratedOf.get(c)
    if (v == null) ratedOf.set(c, (v = inputs.rated(c)))
    return v
  }
  const facts = inputs.facts
  const roleOf = new Map<PoolCard, BreadRole>()
  const role = (c: PoolCard): BreadRole => {
    let r = roleOf.get(c)
    if (r) return r
    const f = facts(c)
    if (isBomb(f, c.typeLine) || rated(c) >= mean + 0.04) r = 'bomb'
    else if (has(f, TAG.removal)) r = 'removal'
    else if (isCreature(c) && has(f, TAG.evasion)) r = 'evasion'
    else if (isCreature(c) && (mvOf(c) <= 3 || (f?.power != null && f.power >= mvOf(c)))) r = 'aggressive'
    else r = 'filler'
    roleOf.set(c, r)
    return r
  }
  const keep = (c: PoolCard) => role(c) === 'bomb' || role(c) === 'removal'
  // Duds: combat tricks, counterspells and weakly rated cards (never bombs or removal).
  const weak = (c: PoolCard) => !keep(c) && rated(c) < mean - 0.03
  const dud = (c: PoolCard) => !keep(c) && (has(facts(c), TAG.combatTrick) || has(facts(c), TAG.counter) || weak(c))
  const BONUS: Record<BreadRole, number> = { bomb: 0.03, removal: 0.02, evasion: 0.01, aggressive: 0.005, filler: 0 }
  const priority = (c: PoolCard) => rated(c) + BONUS[role(c)] - (dud(c) ? 0.015 : 0)
  const byPriority = (x: PoolCard, y: PoolCard) => priority(y) - priority(x) || x.name.localeCompare(y.name)
  const offColours = (c: PoolCard, pair: ManaColor[]) => c.colors.filter((x) => !pair.includes(x))

  const spells = pool.filter((c) => c.type !== 'land')
  if (spells.length < MIN_SPELLS) return []
  // Fixing in the pool: a land or spell that makes any colour or fetches a basic.
  const fixing = [...new Set(pool.filter((c) => has(facts(c), TAG.fixing)).map((c) => c.name))]

  const builds: SuggestedDeck[] = []
  const thin: SuggestedDeck[] = []
  for (let a = 0; a < MANA_ORDER.length; a++) {
    for (let b = a + 1; b < MANA_ORDER.length; b++) {
      const pair = [MANA_ORDER[a], MANA_ORDER[b]]
      const playable = spells.filter((c) => offColours(c, pair).length === 0).sort(byPriority)
      if (!playable.length) continue
      const deck = fillCurve(playable, { size, minCreatures, maxCreatures, role, priority, dud, weak })
      const inDeck = () => new Set(deck)
      const splash: PoolCard[] = []

      // A deliberate splash: up to two off-colour bombs or removal of one extra colour, only with fixing in the pool.
      if (fixing.length && deck.length >= size) {
        const offers = spells.filter((c) => offColours(c, pair).length === 1 && keep(c)).sort(byPriority)
        const third = offers.length ? offColours(offers[0], pair)[0] : null
        for (const c of offers) {
          if (splash.length >= 2 || offColours(c, pair)[0] !== third) continue
          const cut = deck.filter((x) => !keep(x)).reduce<PoolCard | null>((w, x) => (!w || priority(x) < priority(w) ? x : w), null)
          if (!cut || priority(c) - 0.02 <= priority(cut)) break
          deck[deck.indexOf(cut)] = c
          splash.push(c)
        }
      }
      // Short of a full deck in two colours: with fixing in the pool, the best third colour (up to four cards).
      // Nothing else: a deck of four or five colours can't be cast, so the build stays short ("N short").
      // (The live app then adds the best of the rest; it builds only once the draft is done, when that is rare.)
      if (deck.length < size && fixing.length) {
        const have = inDeck()
        const rest = spells.filter((c) => !have.has(c)).sort(byPriority)
        const weight = new Map<ManaColor, number>()
        for (const c of rest) {
          const off = offColours(c, pair)
          if (off.length === 1) weight.set(off[0], (weight.get(off[0]) ?? 0) + priority(c))
        }
        const splashed = splash.length ? offColours(splash[0], pair)[0] : undefined
        const third = splashed ?? [...weight].sort((x, y) => y[1] - x[1])[0]?.[0]
        for (const c of rest) {
          if (deck.length >= size || splash.length >= 4) break
          const off = offColours(c, pair)
          if (third && off.length === 1 && off[0] === third) {
            deck.push(c)
            splash.push(c)
          }
        }
      }

      const avgMv = deck.length ? deck.reduce((t, c) => t + mvOf(c), 0) / deck.length : 0
      const n = deck.filter(isCreature).length
      const removalCount = deck.filter((c) => has(facts(c), TAG.removal)).length
      const evasive = deck.filter((c) => isCreature(c) && has(facts(c), TAG.evasion)).length
      let score = deck.reduce((t, c) => t + rated(c), 0) / deck.length
      const fewCreatures = Math.round(13 * scale)
      if (n < fewCreatures) score -= 0.004 * (fewCreatures - n)
      if (avgMv > 3.4) score -= 0.01 * (avgMv - 3.4)
      if (deck.length < size) score -= 0.01 * (size - deck.length)
      score -= 0.006 * splash.length
      // Depth: a pair with playables to spare can cut its weak cards and fill its curve; it wins a close call.
      score += 0.001 * Math.max(0, Math.min(12, playable.length - size))

      // Basic lands by the spells' coloured symbols (each colour at least one; a splash at least three).
      const need: Partial<Record<ManaColor, number>> = {}
      for (const c of deck) for (const [col, k] of Object.entries(pips(c)) as [ManaColor, number][]) need[col] = (need[col] ?? 0) + k
      if (!Object.keys(need).length) for (const c of pair) need[c] = 1
      const splashColours = [...new Set(splash.flatMap((c) => offColours(c, pair)))]
      const basics = splitLands(need, landCount, splashColours)
      const colors = MANA_ORDER.filter((c) => basics[c])

      deck.sort((x, y) => mvOf(x) - mvOf(y) || byPriority(x, y))
      const have = inDeck()
      const onPair = (c: PoolCard) => offColours(c, pair).length === 0
      const sideboard = spells
        .filter((c) => !have.has(c))
        .sort((x, y) => Number(onPair(y)) - Number(onPair(x)) || byPriority(x, y))
        .slice(0, SIDEBOARD_SIZE)

      const plan = synopsis({ minCreatures, maxCreatures, deck, pair, splash, splashColours, fixing, facts, role, priority, avgMv, basics })
      // A low curve of creatures plays one land fewer (the live app builds it with 16 by itself).
      const lowCurve = deck.length === size && avgMv <= 2.7 && deck.filter((c) => mvOf(c) >= 5).length <= 2 && n >= minCreatures
      const built: SuggestedDeck = {
        colors,
        lands: landCount,
        needed: size,
        playables: playable.length,
        spells: deck,
        basics,
        short: Math.max(0, size - deck.length),
        title: `${pair.join('')}${splashColours.length ? `+${MANA_ORDER.filter((c) => splashColours.includes(c)).join('')}` : ''}`,
        name: `${pair.map((c) => COLOR_NAMES[c]).join('-')} ${plan.style}`,
        style: plan.style,
        why: [`${colors.join('')}: ${n} creature${n === 1 ? '' : 's'}`, removalCount ? `${removalCount} removal` : '', evasive ? `${evasive} evasive` : '', `curve ${avgMv.toFixed(1)}`, splash.length ? `${splash.length} splashed` : ''].filter(Boolean).join(', '),
        score,
        sideboard,
        splash,
        synopsis: plan.sections,
        ...(lowCurve && landCount === DEFAULT_LANDS ? { landHint: 'A low curve: this deck can play 16 lands and one more cheap spell.' } : {}),
      }
      // A pair whose second colour is barely there is another deck's leftovers: only offered when nothing better exists.
      const real = pair.every((col) => deck.filter((c) => c.colors.includes(col)).length >= 4)
      ;(real ? builds : thin).push(built)
    }
  }
  if (!builds.length) builds.push(...thin)
  // One build per card list (filling from a third colour can make two pairs the same deck). The live app also
  // drops a build whose colours, splash included, match a better one's; here each pair keeps its own build,
  // so a pool that splashes the same bomb everywhere still gets its alternatives.
  const seen = new Set<string>()
  builds.sort((x, y) => y.score - x.score)
  const out = builds.filter((d) => {
    const cards = d.spells.map((c) => c.name).sort().join('|')
    if (seen.has(cards)) return false
    seen.add(cards)
    return true
  })
  return out.slice(0, inputs.count ?? 3)
}

interface Fill {
  size: number
  minCreatures: number
  maxCreatures: number
  role(c: PoolCard): BreadRole
  priority(c: PoolCard): number
  dud(c: PoolCard): boolean
  weak(c: PoolCard): boolean
}

/**
 * `size` of `playable` (best first) by BREAD and the curve: bombs and removal,
 * then the best cards that still fit their curve slot and the creature count,
 * then whatever is left; then swaps that fill a short slot or creature count
 * with a card close in quality.
 */
function fillCurve(playable: PoolCard[], { size, minCreatures, maxCreatures, role, priority, dud, weak }: Fill): PoolCard[] {
  const deck: PoolCard[] = []
  const inDeck = new Set<PoolCard>()
  const add = (c: PoolCard) => {
    deck.push(c)
    inDeck.add(c)
  }
  const keep = (c: PoolCard) => role(c) === 'bomb' || role(c) === 'removal'
  // Removal doesn't take a curve slot: cheap answers never crowd out creatures.
  const inSlot = (s: number) => deck.filter((c) => slot(c) === s && role(c) !== 'removal').length
  const creatures = () => deck.filter(isCreature).length
  const maxSpells = size - minCreatures + 1
  const fits = (c: PoolCard) => {
    if (inSlot(slot(c)) >= CURVE_MAX[slot(c)]) return false
    return isCreature(c) ? creatures() < maxCreatures : deck.length - creatures() < maxSpells
  }
  const full = () => deck.length >= size
  // B and R: bombs always, removal while the noncreature spells have room.
  for (const c of playable) {
    if (full()) break
    if (role(c) === 'bomb' || (role(c) === 'removal' && deck.length - creatures() < maxSpells)) add(c)
  }
  // E, A, then the rest: the best that fit (duds wait).
  for (const c of playable) {
    if (full()) break
    if (!inDeck.has(c) && !dud(c) && fits(c)) add(c)
  }
  // Still short: empty curve slots first, then what fits, then over a slot's top within the creature count. Then
  // tricks and counterspells (not weakly rated ones) before creatures past the count (Lab: live plays the 18th
  // creature first), then anything; weak cards last.
  const fill = (group: PoolCard[], passes: ((c: PoolCard) => boolean)[]) => {
    for (const ok of passes) {
      for (const c of group) {
        if (full()) break
        if (!inDeck.has(c) && ok(c)) add(c)
      }
    }
  }
  const underCount = (c: PoolCard) => !isCreature(c) || creatures() < maxCreatures
  const shortPasses = [(c: PoolCard) => inSlot(slot(c)) < CURVE_MIN[slot(c)] && underCount(c), fits, underCount]
  fill(playable.filter((c) => !dud(c)), shortPasses)
  fill(playable.filter((c) => dud(c) && !weak(c)), shortPasses)
  fill(playable.filter((c) => !dud(c)), [() => true])
  fill(playable.filter(dud), [...shortPasses, () => true])
  const swap = (cut: PoolCard, c: PoolCard) => {
    deck[deck.indexOf(cut)] = c
    inDeck.delete(cut)
    inDeck.add(c)
  }
  const weakest = (ok: (c: PoolCard) => boolean) => deck.filter((c) => !keep(c) && ok(c)).reduce<PoolCard | null>((w, c) => (!w || priority(c) < priority(w) ? c : w), null)
  // A short slot: the best bench card for it, for the weakest card of the same kind from a slot with some to spare, when the two are close.
  for (const s of [1, 2, 3, 4, 5, 6]) {
    const bench = playable.filter((c) => !inDeck.has(c) && slot(c) === s)
    while (inSlot(s) < CURVE_MIN[s] && bench.length) {
      const c = bench.shift()!
      const cut = weakest((x) => slot(x) !== s && inSlot(slot(x)) > CURVE_MIN[slot(x)] && isCreature(x) === isCreature(c))
      if (!cut || priority(c) < priority(cut) - 0.03) break
      swap(cut, c)
    }
  }
  // Too few creatures: the best bench creature for the weakest noncreature.
  while (creatures() < minCreatures) {
    const c = playable.find((x) => !inDeck.has(x) && isCreature(x))
    const cut = weakest((x) => !isCreature(x))
    if (!c || !cut || priority(c) < priority(cut) - 0.03) break
    swap(cut, c)
  }
  return deck
}

interface Plan {
  /** Creatures the deck aims for (15 to 17, scaled with the spell count). */
  minCreatures: number
  maxCreatures: number
  deck: PoolCard[]
  pair: ManaColor[]
  splash: PoolCard[]
  splashColours: ManaColor[]
  fixing: string[]
  facts(c: PoolCard): CardFacts | undefined
  role(c: PoolCard): BreadRole
  priority(c: PoolCard): number
  avgMv: number
  basics: Partial<Record<ManaColor, number>>
}

/** The deck in plain words, from its own cards only. */
function synopsis({ minCreatures, maxCreatures, deck, pair, splash, splashColours, fixing, facts, role, priority, avgMv, basics }: Plan): { style: DeckStyle; sections: [string, string][] } {
  const best = [...deck].sort((x, y) => priority(y) - priority(x))
  const top = (test: (c: PoolCard) => boolean, n = 3) => [...new Set(best.filter(test).map((c) => c.name))].slice(0, n)
  const tagged = (tag: number, n = 4) => top((c) => has(facts(c), tag), n)

  const bombs = top((c) => role(c) === 'bomb', 2)
  const removal = tagged(TAG.removal, 3)
  const evasive = top((c) => isCreature(c) && has(facts(c), TAG.evasion), 4)
  const draw = tagged(TAG.cardAdvantage, 2)
  // Finishers: big creatures, or evasive ones that hit hard.
  const finishers = top((c) => isCreature(c) && (mvOf(c) >= 5 || (has(facts(c), TAG.evasion) && (facts(c)?.power ?? 0) >= 3)), 2)
  const twoDrops = deck.filter((c) => isCreature(c) && mvOf(c) <= 2).length
  const removalCount = deck.filter((c) => has(facts(c), TAG.removal)).length
  const creatures = deck.filter(isCreature).length
  const style: DeckStyle = removalCount >= 5 && (creatures <= 14 || avgMv >= 3.3) ? 'control' : avgMv <= 3.0 && twoDrops >= 6 ? 'aggro' : 'midrange'
  const colours = pair.map((c) => COLOR_NAMES[c]).join('-')
  const theme = evasive.length >= 4 ? ' fliers' : ''
  const threats = bombs.length ? bombs : finishers

  const plan =
    style === 'aggro'
      ? `Curve out with your ${twoDrops} two-drops and attack before they set up${threats.length ? `, then finish with ${listNames(threats)}` : ''}.`
      : style === 'control'
        ? `Answer what they play with your ${removalCount} removal spells${draw.length ? `, pull ahead on cards with ${listNames(draw)}` : ''}${threats.length ? ` and win late with ${listNames(threats)}` : ''}.`
        : `Trade early with your ${creatures} creatures, take over the middle turns${threats.length ? ` with ${listNames(threats)}` : ''}${removalCount ? `, and back them with ${removalCount} removal spell${removalCount === 1 ? '' : 's'}` : ''}.`

  // Synergies: themes that more than one card shares, with the cards named.
  const synergies: string[] = []
  const types = new Map<string, string[]>()
  for (const c of best.filter(isCreature)) for (const t of subtypes(c.typeLine)) types.set(t, [...(types.get(t) ?? []), c.name])
  // A type only counts with a card that rewards it ("other Knights", "Goblins you control").
  const rewards = (type: string) => (c: PoolCard) => !!facts(c)?.payoffs.includes(type)
  const tribe = [...types].filter(([t, names]) => new Set(names).size >= 3 && deck.some(rewards(t))).sort((x, y) => y[1].length - x[1].length)[0]
  if (tribe) {
    const [type, names] = tribe
    const payoff = top(rewards(type), 2)
    const copies = new Map<string, number>()
    for (const n of names) copies.set(n, (copies.get(n) ?? 0) + 1)
    const listed = [...copies].slice(0, 4).map(([n, k]) => (k > 1 ? `${n} ×${k}` : n))
    synergies.push(`${names.length} ${type}s (${listNames(listed)}), rewarded by ${listNames(payoff)}.`)
  }
  const counters = tagged(TAG.counters)
  if (counters.length >= 3) synergies.push(`${listNames(counters)} all use +1/+1 counters, so your creatures keep growing.`)
  const tokens = tagged(TAG.tokens)
  const anthems = tagged(TAG.anthem, 2)
  if (tokens.length >= 2 && anthems.length) synergies.push(`${listNames(tokens)} go wide with tokens, and ${listNames(anthems)} ${verb(anthems, 'pumps', 'pump')} the whole team.`)
  else if (tokens.length >= 3) synergies.push(`${listNames(tokens)} make extra bodies to block with or swarm.`)
  const sac = tagged(TAG.sacOutlet, 2)
  const fodder = tagged(TAG.dies | TAG.tokens)
    .filter((n) => !sac.includes(n))
    .slice(0, 3)
  if (sac.length && fodder.length >= 2) synergies.push(`${listNames(sac)} turn${sac.length === 1 ? 's' : ''} ${listNames(fodder)} into extra value.`)
  const spellsMatter = tagged(TAG.spells, 2)
  const instants = deck.filter((c) => /\b(Instant|Sorcery)\b/.test(c.typeLine ?? '')).length
  if (spellsMatter.length && instants >= 6) synergies.push(`${listNames(spellsMatter)} ${verb(spellsMatter, 'pays', 'pay')} off your ${instants} instants and sorceries.`)
  const yard = tagged(TAG.yard)
  if (yard.length >= 2) synergies.push(`${listNames(yard)} ${verb(yard, 'gets', 'get')} value back from your graveyard.`)
  const life = tagged(TAG.lifegain)
  if (life.length >= 3) synergies.push(`${listNames(life)} gain life to outlast faster decks.`)
  if (evasive.length >= 3) synergies.push(`${listNames(evasive)} ${verb(evasive, 'gets', 'get')} past blockers: your main way to close the game.`)
  if (!synergies.length) synergies.push('No single theme: it wins on card quality, with efficient creatures backed by removal.')

  const otherFinishers = finishers.filter((n) => !bombs.includes(n))
  const key = [
    bombs.length ? `Bombs: ${listNames(bombs)}.` : '',
    removal.length ? `Removal: ${listNames(removal)}.` : '',
    otherFinishers.length ? `Finishers: ${listNames(otherFinishers)}.` : '',
    splash.length ? `Splash: ${listNames(splash.map((c) => c.name))} (${listNames(splashColours.map((c) => COLOR_NAMES[c]))}${fixing.length ? `, with ${listNames(fixing.slice(0, 2))}` : ''}).` : '',
  ]
    .filter(Boolean)
    .join(' ')

  const save = removal.length ? ` (${listNames(removal.slice(0, 2))})` : ''
  const how =
    style === 'aggro'
      ? `Keep 2–3 landers with two-drops; mulligan hands with no play by turn 3. Attack every turn, and use removal${save} on blockers to keep the damage coming.`
      : style === 'control'
        ? `Keep hands with 3–4 lands and removal. Spend cheap removal to survive the early turns, and save your best${save} for their bombs.`
        : `Keep 2–4 landers with a play by turn 3. Trade off early, then take over on turns 4–6. Save removal${save} for their best creature or fliers rather than the first thing you see.`
  const landText = MANA_ORDER.filter((c) => basics[c]).map((c) => `${basics[c]} ${BASIC_NAME[c]}`).join(', ')

  // Creatures and spells (Lab): 15 to 17 creatures in 23, the rest removal, tricks and card draw.
  const others = deck.length - creatures
  const mix = `${creatures} creature${creatures === 1 ? '' : 's'} and ${others} noncreature spell${others === 1 ? '' : 's'}`
  const balance =
    creatures > maxCreatures ? `${mix}: the pool has few good noncreature spells.` : creatures < minCreatures ? `${mix}: the pool is short of good creatures, so keep yours alive.` : `${mix}, a sound balance.`

  const sections: [string, string][] = [
    ['Plan', `${colours}${theme} (${style}). ${plan} ${balance}`],
    ['Synergies', synergies.slice(0, 3).join(' ')],
  ]
  if (key) sections.push(['Key cards', key])
  sections.push(['How to play', `${how} Lands: ${landText}.`])
  return { style, sections }
}

/** `count` basic lands split by `need` (coloured symbols per colour): in proportion, every colour at least one, a `splash` colour at least three (when there's room). */
export function splitLands(need: Partial<Record<ManaColor, number>>, count: number, splash: readonly ManaColor[] = []): Partial<Record<ManaColor, number>> {
  const cols = MANA_ORDER.filter((c) => (need[c] ?? 0) > 0)
  const total = cols.reduce((t, c) => t + need[c]!, 0)
  if (!total) return {}
  const min = (c: ManaColor) => (splash.includes(c) ? 3 : 1)
  // Largest remainder: each colour its share, rounded so the total is exact.
  const share = new Map(cols.map((c) => [c, (count * need[c]!) / total]))
  const out = new Map(cols.map((c) => [c, Math.floor(share.get(c)!)]))
  let left = count - [...out.values()].reduce((a, b) => a + b, 0)
  for (const c of [...cols].sort((a, b) => share.get(b)! - out.get(b)! - (share.get(a)! - out.get(a)!))) {
    if (left-- <= 0) break
    out.set(c, out.get(c)! + 1)
  }
  // Minimums (one each, three for a splash), taken from the biggest colour.
  for (const c of cols) {
    while (out.get(c)! < min(c)) {
      const big = cols.reduce((a, b) => (out.get(a)! >= out.get(b)! ? a : b))
      if (big === c || out.get(big)! <= min(big)) break
      out.set(big, out.get(big)! - 1)
      out.set(c, out.get(c)! + 1)
    }
  }
  return Object.fromEntries([...out].filter(([, k]) => k > 0))
}
