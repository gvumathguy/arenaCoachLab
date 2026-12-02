/**
 * Draft pick help for the overlay and its pop-up (pure, no React): grades on
 * the Lab's own scale, the two lists ("Best overall" and "Best in your
 * colours"), which picks count toward your colours, and fit tags.
 *
 * The user's rule: pack 1 pick 1 (nothing counted yet) is one list on card
 * quality alone; after that, two lists. Your colours come only from counted
 * picks; set-aside picks and late low-value picks don't count.
 */
import { rankPack } from '../log/draftLog'
import { MANA_ORDER, type ManaColor } from '../models'
import { curveFit, type PoolCard } from './landPlan'
import type { CardRating, SetRatings } from './ratingsAggregate'

// ---------- Ratings and grades ----------

/** A card's rating by name, falling back to the front face of a double-faced card. */
export function ratingFor(ratings: SetRatings | undefined, name: string): CardRating | undefined {
  if (!ratings) return undefined
  return ratings.cards[name] ?? ratings.cards[name.split(' // ')[0]]
}

export const LETTERS = ['F', 'D', 'C-', 'C', 'C+', 'B-', 'B', 'B+', 'A-', 'A', 'A+'] as const
/** Cards with a win rate a set needs before letters mean anything. */
export const MIN_GRADED_CARDS = 20
/** Width of one letter step, in standard deviations (open item 7.5: tune here). */
export const GRADE_BAND_SD = 0.5

export interface GradeScale { mean: number; sd: number }
export interface Grade { letter: string; rank: number }

/** Mean and population standard deviation of the set's win rates when drawn; null for pick-order-only sets. */
export function gradeScale(ratings: SetRatings | undefined): GradeScale | null {
  if (!ratings) return null
  const xs = Object.values(ratings.cards).map((r) => r.gih).filter((g): g is number => g != null)
  if (xs.length < MIN_GRADED_CARDS) return null
  const mean = xs.reduce((a, b) => a + b, 0) / xs.length
  const sd = Math.sqrt(xs.reduce((a, b) => a + (b - mean) ** 2, 0) / xs.length)
  return sd > 0 ? { mean, sd } : null
}

/** The set's average card is C+; each half standard deviation is one step (A+ at +3 sd, F at -2 sd). */
export function gradeOf(rating: CardRating | undefined, scale: GradeScale | null): Grade | null {
  if (rating?.gih == null || !scale) return null
  const rank = Math.max(0, Math.min(10, Math.round((rating.gih - scale.mean) / scale.sd / GRADE_BAND_SD) + 4))
  return { letter: LETTERS[rank], rank }
}

// ---------- Fit ----------

export interface Fit { kind: 'yours' | 'any' | 'adds'; adds: ManaColor[] }

/** Colourless fits any deck; all colours yours is "Yours"; otherwise the colours it adds (WUBRG order). */
export function fitOf(card: Pick<PoolCard, 'colors'>, yours: readonly ManaColor[]): Fit {
  if (!card.colors.length) return { kind: 'any', adds: [] }
  const adds = MANA_ORDER.filter((c) => card.colors.includes(c) && !yours.includes(c))
  return adds.length ? { kind: 'adds', adds } : { kind: 'yours', adds: [] }
}

export function fitLabel(fit: Fit): string {
  return fit.kind === 'yours' ? 'Yours' : fit.kind === 'any' ? 'Any deck' : `Adds ${fit.adds.join('')}`
}

/** "R-W" (in the order given; your colours come in count order). */
export const colourLetters = (colours: readonly ManaColor[]) => colours.join('-')

// ---------- The two lists ----------

export type Ranked = PoolCard & { quality: number; fit: Fit }
export interface PackLists { mode: 'single' | 'two'; overall: Ranked[]; inColours: Ranked[] }

/**
 * Best overall: the pack by quality alone (ties: curve, then name), no colour
 * logic. Best in your colours: the same order, only cards whose colours are all
 * yours (colourless included). Without a ratings file (`rated: false`) the
 * order falls back to rankPack (colours and curve) over the counted picks.
 */
export function packLists(pack: PoolCard[], yours: readonly ManaColor[], quality: (c: PoolCard) => number, lands: number, opts: { rated?: boolean; counted?: PoolCard[] } = {}): PackLists {
  const withQ = pack.map((c) => ({ ...c, quality: quality(c), fit: fitOf(c, yours) }))
  let overall: Ranked[]
  if (opts.rated === false) {
    const order = rankPack(pack, opts.counted ?? [], { lands, quality })
    const used = new Set<number>()
    overall = order.map((o) => {
      const i = withQ.findIndex((c, k) => !used.has(k) && c.grpId === o.grpId)
      used.add(i)
      return withQ[i]
    })
  } else {
    overall = withQ.sort((a, b) => b.quality - a.quality || curveFit(b.manaValue, lands) - curveFit(a.manaValue, lands) || a.name.localeCompare(b.name))
  }
  const mode = yours.length ? 'two' : 'single'
  const inColours = yours.length ? overall.filter((c) => c.colors.every((x) => yours.includes(x))) : []
  return { mode, overall, inColours }
}

export function reasonFor(o: { list: 'single' | 'overall' | 'yours'; rating?: CardRating; alsoBestOverall?: boolean; yours?: readonly ManaColor[] }): string {
  if (o.list === 'yours') return o.alsoBestOverall ? 'Also best overall' : `Best ${colourLetters(o.yours ?? [])} card here`
  if (o.rating?.gih != null) return 'Highest win rate in the pack'
  if (o.rating?.ata != null) return 'Picked earliest by 17Lands players'
  return ''
}

// ---------- Which picks count ----------

export const DEFAULT_PACK_SIZE = 14
export const LATE_FROM_PICK = 10
/** C or lower. */
export const LATE_MAX_RANK = 3
export const LATE_MIN_ATA = 8
/** The second colour counts as yours at this share of the first colour's picks. */
export const SECOND_COLOUR_SHARE = 0.34

export type PickStatus = 'counted' | 'aside' | 'late'
export interface PickMark { grpId: number; mark: 'count' | 'aside' }
export type PickMarks = Record<number, PickMark>
export interface Position { pack: number; pick: number }

export function pickPosition(index: number, packSize = DEFAULT_PACK_SIZE): Position {
  return { pack: Math.floor(index / packSize) + 1, pick: (index % packSize) + 1 }
}

/** A mark for that index wins when it is for the same card; otherwise the default. */
export function pickStatus(index: number, grpId: number, marks: PickMarks, counted: boolean): PickStatus {
  const m = marks[index]
  if (m && m.grpId === grpId) return m.mark === 'aside' ? 'aside' : 'counted'
  return counted ? 'counted' : 'late'
}

/** Late low-value picks start uncounted; unrated cards and Sealed pools (no position) always count. */
export function defaultCounted(position: Position | null, rating: CardRating | undefined, scale: GradeScale | null): boolean {
  if (!position || position.pick < LATE_FROM_PICK || !rating) return true
  const g = gradeOf(rating, scale)
  if (g) return g.rank > LATE_MAX_RANK
  if (rating.gih == null && rating.ata != null) return rating.ata < LATE_MIN_ATA
  return true
}

/** The status of every pick (oldest first). Sealed: everything counts. */
export function classifyPicks(picks: PoolCard[], record: { marks: PickMarks; packSize?: number }, rating: (c: PoolCard) => CardRating | undefined, scale: GradeScale | null, sealed: boolean): PickStatus[] {
  if (sealed) return picks.map(() => 'counted')
  return picks.map((c, i) => pickStatus(i, c.grpId, record.marks, defaultCounted(pickPosition(i, record.packSize ?? DEFAULT_PACK_SIZE), rating(c), scale)))
}

export interface YourColours {
  colours: ManaColor[]
  counts: Partial<Record<ManaColor, number>>
  /** Colours with a count, in count order (for the tracker line and lane). */
  order: ManaColor[]
  counted: number
  notCounted: number
}

/**
 * Your colours from counted picks only: each card adds 1 to each of its colours
 * (lands and colourless add nothing). The top colour is yours; the second too
 * when it has at least SECOND_COLOUR_SHARE of the first's count. Never three.
 */
export function yourColours(picks: { card: PoolCard; status: PickStatus }[], quality: (c: PoolCard) => number): YourColours {
  const counts: Partial<Record<ManaColor, number>> = {}
  const q: Partial<Record<ManaColor, number>> = {}
  let counted = 0
  for (const { card, status } of picks) {
    if (status !== 'counted') continue
    counted++
    if (card.type === 'land') continue
    for (const c of card.colors) {
      counts[c] = (counts[c] ?? 0) + 1
      q[c] = (q[c] ?? 0) + quality(card)
    }
  }
  const order = (Object.keys(counts) as ManaColor[]).sort((a, b) => counts[b]! - counts[a]! || (q[b] ?? 0) - (q[a] ?? 0) || MANA_ORDER.indexOf(a) - MANA_ORDER.indexOf(b))
  const colours: ManaColor[] = []
  if (order[0]) {
    colours.push(order[0])
    const first = counts[order[0]]!
    if (order[1] && counts[order[1]]! >= SECOND_COLOUR_SHARE * first) colours.push(order[1])
  }
  return { colours, counts, order, counted, notCounted: picks.length - counted }
}

// ---------- Small helpers ----------

/** Non-land cards by mana value: 0–1, 2, 3, 4, 5, 6+. */
export function curveCounts(cards: PoolCard[]): number[] {
  const out = [0, 0, 0, 0, 0, 0]
  for (const c of cards) {
    if (c.type === 'land') continue
    const mv = c.manaValue ?? 0
    out[Math.max(0, Math.min(5, mv - 1))]++
  }
  return out
}

/**
 * One draft's key for its marks: the event, the first pick and (when the log showed it) a short
 * hash of the first pack, so the same event drafted twice with the same first pick doesn't share
 * marks. Null before any pick.
 */
export function draftKey(state: { event: string; picked: number[]; firstPack?: number[] }): string | null {
  if (!state.picked.length) return null
  const base = `${state.event}#${state.picked[0]}`
  if (!state.firstPack?.length) return base
  let h = 5381
  for (const id of [...state.firstPack].sort((a, b) => a - b)) h = ((h * 33) ^ id) >>> 0
  return `${base}#${h.toString(36)}`
}

export const MIN_PACK_SIZE = 8
export const MAX_PACK_SIZE = 16

/**
 * The pack size from what's on screen: in pack 1, the cards left plus the picks made; later
 * (pack 1 never seen), the picks made in earlier packs over the packs done. Only with a pack on
 * screen (between picks the counts are one apart), and only a whole number from 8 to 16.
 */
export function packSizeFrom(s: { sealed: boolean; packNumber: number; pickNumber: number; pack: number[]; picked: number[] }): number | null {
  if (s.sealed || !s.pack.length) return null
  const n = s.packNumber === 1 ? s.pack.length + s.pickNumber - 1 : s.packNumber >= 2 ? (s.picked.length - (s.pickNumber - 1)) / (s.packNumber - 1) : NaN
  return Number.isInteger(n) && n >= MIN_PACK_SIZE && n <= MAX_PACK_SIZE ? n : null
}
