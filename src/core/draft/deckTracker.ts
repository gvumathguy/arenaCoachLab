/**
 * The deck tracker's numbers for one game (live: `trackerView` in
 * overlay_controller.dart): every card of the deck with the copies still in
 * the library and the chance to draw it, plus lands and spells left. Worked
 * out only from the player's own list and their cards seen outside the
 * library; the library's order is unknown and never guessed. Pure.
 */
import { isLand } from '../cards/cardInfo'
import type { MatchGameState } from '../log/matchLog'
import type { ManaColor } from '../models'

/** The "within N draws" column: your next three draws. */
export const TRACKER_DRAWS = 3

/**
 * The chance at least one of `copies` cards comes in the next `draws` draws
 * from a library of `library` cards (1 draw: copies ÷ library), 0–1.
 */
export function drawOdds(copies: number, library: number, draws = 1): number {
  if (copies <= 0 || library <= 0 || draws <= 0) return 0
  if (copies >= library) return 1
  const n = Math.min(draws, library)
  let miss = 1
  for (let i = 0; i < n; i++) miss *= Math.max(0, library - copies - i) / (library - i)
  return Math.min(1, Math.max(0, 1 - miss))
}

/** What the tracker needs to know about a card. */
export interface TrackerCard {
  name: string
  typeLine?: string
  manaValue?: number
  colors: readonly ManaColor[]
  manaCost?: string
}

export interface TrackerRow {
  /** One id for the card (a deck can hold several printings of one name). */
  grpId: number
  name: string
  /** Copies still in the library, and in the deck this game. */
  left: number
  total: number
  /** The chance the next draw is this card. */
  odds: number
  /** The chance of at least one copy within `TrackerView.draws` draws. */
  within: number
  land: boolean
  manaValue: number
  colors: readonly ManaColor[]
  manaCost?: string
}

export interface TrackerView {
  /** 1, 2 or 3 (best of three). */
  gameNumber: number
  /** The game is over (the next one starts the count again). */
  over: boolean
  /** Cards left in the library, and in the deck. */
  left: number
  deckSize: number
  /** Lands and spells still in the library. */
  lands: number
  spells: number
  /** The chance the next draw is a land, and of at least one land within `draws` draws. */
  landOdds: number
  landWithin: number
  draws: number
  /** Every card of the deck, by mana value then name, lands last. */
  rows: TrackerRow[]
}

export function trackerView(g: MatchGameState, card: (grpId: number) => TrackerCard | undefined, opts: { draws?: number } = {}): TrackerView {
  const draws = opts.draws ?? TRACKER_DRAWS
  const byName = new Map<string, TrackerRow>()
  let lands = 0
  let spells = 0
  for (const [id, total] of g.deck) {
    const c = card(id)
    const name = c?.name ?? `Card #${id}`
    const land = isLand(c?.typeLine)
    const left = g.remaining.get(id) ?? 0
    if (land) lands += left
    else spells += left
    const row = byName.get(name)
    if (row) {
      row.left += left
      row.total += total
    } else {
      byName.set(name, { grpId: id, name, left, total, odds: 0, within: 0, land, manaValue: c?.manaValue ?? 0, colors: c?.colors ?? [], manaCost: c?.manaCost })
    }
  }
  const rows = [...byName.values()]
  for (const r of rows) {
    r.odds = drawOdds(r.left, g.left)
    r.within = drawOdds(r.left, g.left, draws)
  }
  rows.sort((a, b) => Number(a.land) - Number(b.land) || a.manaValue - b.manaValue || a.name.localeCompare(b.name))
  return { gameNumber: g.gameNumber, over: g.over, left: g.left, deckSize: g.deckSize, lands, spells, landOdds: drawOdds(lands, g.left), landWithin: drawOdds(lands, g.left, draws), draws, rows }
}

/** "41%"; a chance that rounds to 0 but isn't shows "<1%". */
export function pct(x: number): string {
  const n = Math.round(x * 100)
  return n === 0 && x > 0 ? '<1%' : `${n}%`
}
