/**
 * What a card's own text and stats say about it in Limited (port of the live
 * app's rating_sources.dart): tags such as removal and evasion, the themes it
 * plays into, and a day-one estimate of its quality for sets with no win-rate
 * data. Pure; the facts come from public/data/facts.json (built from Scryfall
 * by scripts/build-facts.mts), so nothing is fetched while drafting.
 */

export type Rarity = 'common' | 'uncommon' | 'rare' | 'mythic'
export const RARITIES: Rarity[] = ['common', 'uncommon', 'rare', 'mythic']

/** One bit per thing the rules text does. */
export const TAG = {
  removal: 1,
  evasion: 2,
  cardAdvantage: 4,
  fixing: 8,
  combatTrick: 16,
  counter: 32,
  counters: 64,
  tokens: 128,
  anthem: 256,
  sacOutlet: 512,
  dies: 1024,
  yard: 2048,
  mill: 4096,
  lifegain: 8192,
  spells: 16384,
  flying: 32768,
  /** The card has rules text at all. */
  text: 65536,
} as const

const RULES: [number, RegExp][] = [
  [TAG.removal, /destroy target|exile target (?!card)|deals? \d+ damage to (?:any target|target creature)|target creature gets -\d|fights? (?:another )?target|-X\/-X/i],
  [TAG.evasion, /\b(flying|menace|trample|can.t be blocked|unblockable)\b/i],
  [TAG.cardAdvantage, /draw (?:a|two|three|x) cards?|draws? (?:a|two) cards?|return target .* card from your graveyard to your hand|create (?:a|two) .*token/i],
  [TAG.fixing, /add one mana of any|search your library for a basic land|any color/i],
  [TAG.combatTrick, /^target creature gets \+\d/im],
  [TAG.counter, /counter target spell/i],
  [TAG.counters, /\+1\/\+1 counter/i],
  [TAG.tokens, /create .*token/i],
  [TAG.anthem, /creatures you control get \+/i],
  [TAG.sacOutlet, /sacrifice (?:a|another)/i],
  [TAG.dies, /when(?:ever)? .* dies/i],
  [TAG.yard, /from your graveyard/i],
  [TAG.mill, /mill/i],
  [TAG.lifegain, /gain \d+ life|you gain life/i],
  [TAG.spells, /instant or sorcery|whenever you cast a noncreature/i],
  [TAG.flying, /\bflying\b/i],
]

/** The tags in a card's rules text, as bits. */
export function tagBits(oracle: string): number {
  if (!oracle.trim()) return 0
  let bits: number = TAG.text
  for (const [bit, re] of RULES) if (re.test(oracle)) bits |= bit
  return bits
}

const NOT_A_TYPE = new Set(['Aura', 'Equipment', 'Vehicle', 'Instant', 'Sorcery', 'Creature', 'Artifact', 'Enchantment', 'Land', 'Planeswalker', 'Legendary', 'Saga', 'Other', 'Each', 'Another', 'Permanent', 'Historic', 'Token', 'Room', 'Treasure', 'Food', 'Clue', 'Blood', 'Map'])
const singular = (w: string) => (/ves$/.test(w) ? w.replace(/ves$/, 'f') : w.replace(/s$/, ''))

/** Creature types the text rewards as a group ("other Knights", "Goblins you control", "Elf spells"), singular. */
export function payoffTypes(oracle: string): string[] {
  const out = new Set<string>()
  for (const m of oracle.matchAll(/(?:\b[Oo]ther|\b[Ee]ach|\b[Aa]nother) ([A-Z][a-z]+)\b|\b([A-Z][a-z]+s) you control|\b([A-Z][a-z]+) spells?\b/g)) {
    const w = singular(m[1] ?? m[2] ?? m[3])
    if (!NOT_A_TYPE.has(w)) out.add(w)
  }
  return [...out]
}

/** A row of facts.json: [rarity 0–3, tag bits, power, toughness, payoff types joined by "|"]; trailing blanks left off. */
export type FactRow = [number, number, (number | null)?, (number | null)?, string?]

const stat = (v?: string) => (v != null && /^-?\d+$/.test(v) ? Number(v) : null)

/** A Scryfall card's facts as a row (the build script). */
export function toRow(c: { rarity?: string; oracle?: string; power?: string; toughness?: string }): FactRow {
  const oracle = c.oracle ?? ''
  const row: FactRow = [Math.max(0, RARITIES.indexOf((c.rarity ?? 'common') as Rarity)), tagBits(oracle)]
  const p = stat(c.power)
  const t = stat(c.toughness)
  const pay = payoffTypes(oracle).join('|')
  if (p != null || t != null || pay) row.push(p, t)
  if (pay) row.push(pay)
  return row
}

/** A card as Scryfall gives it (the fields the build script reads). */
export interface ScryfallFace {
  oracle_text?: string
  power?: string
  toughness?: string
}
export interface ScryfallCard extends ScryfallFace {
  name: string
  rarity?: string
  card_faces?: ScryfallFace[]
}

/**
 * A Scryfall card's row: rarity, the front face's stats and payoffs, and the
 * tags of every face together (an adventure's removal, a back face's flying).
 */
export function scryfallRow(c: ScryfallCard): FactRow {
  const faces = c.card_faces ?? []
  const front = faces[0]
  const row = toRow({ rarity: c.rarity, oracle: c.oracle_text ?? front?.oracle_text ?? '', power: c.power ?? front?.power, toughness: c.toughness ?? front?.toughness })
  for (const f of faces.slice(1)) row[1] |= tagBits(f.oracle_text ?? '')
  return row
}

export interface CardFacts {
  rarity: Rarity
  bits: number
  power?: number
  toughness?: number
  /** Creature types the card rewards. */
  payoffs: string[]
  /** Rarity and rules text are known (from the facts file); false: judged on type, cost and colours alone. */
  full: boolean
}

export function factsFromRow(row: FactRow): CardFacts {
  return { rarity: RARITIES[row[0]] ?? 'common', bits: row[1] ?? 0, power: row[2] ?? undefined, toughness: row[3] ?? undefined, payoffs: row[4] ? row[4].split('|') : [], full: true }
}

const BASIC: CardFacts = { rarity: 'common', bits: 0, payoffs: [], full: false }
/** A card the facts file doesn't have: a common with no known text. */
export const basicFacts = (): CardFacts => BASIC

export const has = (f: CardFacts | undefined, tag: number) => !!f && (f.bits & tag) !== 0

/** A mythic, or a rare planeswalker. */
export const isBomb = (f: CardFacts | undefined, typeLine = '') => !!f && (f.rarity === 'mythic' || (f.rarity === 'rare' && typeLine.includes('Planeswalker')))

/** The Limited themes: cards that share one work together. */
export const THEMES: [string, number][] = [
  ['+1/+1 counters', TAG.counters],
  ['go-wide tokens', TAG.tokens | TAG.anthem],
  ['sacrifice', TAG.sacOutlet | TAG.dies],
  ['graveyard', TAG.yard | TAG.mill],
  ['lifegain', TAG.lifegain],
  ['spells', TAG.spells],
  ['fliers', TAG.flying],
]
export const themesOf = (f: CardFacts | undefined): string[] => (f ? THEMES.filter(([, mask]) => (f.bits & mask) !== 0).map(([name]) => name) : [])

const fronts = new WeakMap<object, Map<string, FactRow>>()
const cache = new WeakMap<FactRow, CardFacts>()
/** Facts by card name, the full name or the front face of "A // B" (either may be how the list names it). */
export function lookupFacts(rows: Record<string, FactRow>, name: string): CardFacts | undefined {
  let row: FactRow | undefined = rows[name] ?? rows[name.split(' // ')[0]]
  if (!row && !name.includes(' // ')) {
    let byFront = fronts.get(rows)
    if (!byFront) {
      byFront = new Map()
      for (const k of Object.keys(rows)) if (k.includes(' // ')) byFront.set(k.split(' // ')[0], rows[k])
      fronts.set(rows, byFront)
    }
    row = byFront.get(name)
  }
  if (!row) return undefined
  let f = cache.get(row)
  if (!f) cache.set(row, (f = factsFromRow(row)))
  return f
}

const clamp = (n: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, n))

/** The scale every card is ranked on: a weak card's win rate when drawn, and a bomb's. */
export const SCORE_FLOOR = 0.45
export const SCORE_SPAN = 0.21
/** A win-rate-like score as 0–100 (the pick score's scale). */
export const toPoints = (score: number) => clamp(Math.round(((score - SCORE_FLOOR) / SCORE_SPAN) * 100), 0, 100)
/** A change of score in points. */
export const deltaPoints = (by: number) => Math.round((Math.abs(by) / SCORE_SPAN) * 100)

export interface EstimateCard {
  /** The Lab's bucket: creature, spell, land, other. */
  type: string
  typeLine?: string
  manaValue?: number
  colors: readonly string[]
}

/**
 * A card's quality from its facts alone, on the win-rate scale (about 0.47 to
 * 0.65, an average card near 0.55): rarity, what the rules text does, body for
 * cost, the curve and how many colours it needs.
 */
export function estimateScore(card: EstimateCard, f: CardFacts = BASIC): number {
  const typeLine = card.typeLine ?? ''
  const creature = card.type === 'creature'
  const land = card.type === 'land'
  const mv = card.manaValue ?? 0
  let s = 0.54
  s += f.rarity === 'mythic' ? 0.045 : f.rarity === 'rare' ? 0.035 : f.rarity === 'uncommon' ? 0.015 : 0
  if (has(f, TAG.removal)) s += 0.035
  if (has(f, TAG.evasion) && creature) s += 0.014
  if (has(f, TAG.cardAdvantage)) s += 0.014
  if (isBomb(f, typeLine)) s += 0.02
  if (has(f, TAG.combatTrick)) s -= 0.01
  if (has(f, TAG.counter)) s -= 0.008
  if (land) s += has(f, TAG.fixing) ? -0.01 : -0.045
  if (creature && f.power != null && f.toughness != null && mv > 0) {
    // 2/2 for 2, 3/3 for 3…
    s += clamp((f.power + f.toughness - (2 * mv + 1)) * 0.006, -0.024, 0.018)
  }
  // Two- to four-drops are the core of a Limited deck.
  if (!land) s += mv <= 1 ? -0.004 : mv <= 3 ? 0.006 : mv === 4 ? 0.003 : mv === 5 ? -0.002 : mv === 6 ? -0.01 : -0.022
  // One colour is easy to play; three or more is hard; colourless fits any deck.
  const n = card.colors.length
  s += n === 0 ? 0.004 : n === 1 ? 0 : n === 2 ? -0.006 : -0.016
  // A creature with no rules text at all: a little below.
  if (f.full && creature && !has(f, TAG.text)) s -= 0.004
  return clamp(s, 0.45, 0.66)
}
