import { MANA_ORDER, type CardEntry, type Deck, type ManaColor, type MatchResult } from '../models'

/**
 * One card's numbers in a deck's games, as the live app's `Metrics.cardStats`, `openerImpact`
 * and `deadCards` define them. Only games with card detail count (a match the log gave just a
 * result for says nothing about what was drawn).
 */
export interface DeckCardStat {
  card: string
  /** Games it was in the opening hand or drawn. */
  drawn: number
  winRateDrawn: number | null
  notDrawn: number
  winRateNotDrawn: number | null
  /** Win rate when drawn minus win rate when not; null when either side has no games. */
  impact: number | null
  /** Games it was in the kept opening hand. */
  opened: number
  winRateOpened: number | null
  /** Games it was cast in. */
  castGames: number
  winRateCast: number | null
  /** Every cast (a recast counts again). */
  casts: number
  /** Games it was drawn and never cast. */
  stuck: number
}

/** The live app's sample sizes: a rate on a deck-list row, an opening-hand rate, a keep or cut suggestion. */
export const MIN_DRAWN_SHOWN = 4
export const MIN_OPENED_SHOWN = 3
export const MIN_DRAWN_ADVICE = 5
/** A card "clearly" helps or hurts from this gap between drawn and not drawn. */
export const IMPACT_GAP = 0.08

const share = (wins: number, of: number) => (of ? wins / of : null)

export function deckCardStats(games: readonly MatchResult[]): { games: number; cards: DeckCardStat[] } {
  const detailed = games.filter((x) => x.drawn !== undefined)
  const total = detailed.length
  const wins = detailed.filter((x) => x.won).length
  type Row = { drawn: number; drawnW: number; opened: number; openedW: number; castGames: number; castW: number; casts: number; stuck: number }
  const by = new Map<string, Row>()
  const row = (card: string) => {
    let r = by.get(card)
    if (!r) by.set(card, (r = { drawn: 0, drawnW: 0, opened: 0, openedW: 0, castGames: 0, castW: 0, casts: 0, stuck: 0 }))
    return r
  }
  for (const x of detailed) {
    const w = x.won ? 1 : 0
    const cast = x.cast ? new Set(x.cast) : null
    for (const c of new Set(x.drawn)) {
      const r = row(c)
      r.drawn++
      r.drawnW += w
      if (cast && !cast.has(c)) r.stuck++
    }
    for (const c of new Set(x.opening ?? [])) {
      const r = row(c)
      r.opened++
      r.openedW += w
    }
    for (const c of cast ?? []) {
      const r = row(c)
      r.castGames++
      r.castW += w
    }
    for (const c of x.cast ?? []) row(c).casts++
  }
  const cards = [...by.entries()]
    .map(([card, r]): DeckCardStat => {
      const winRateDrawn = share(r.drawnW, r.drawn)
      const winRateNotDrawn = share(wins - r.drawnW, total - r.drawn)
      return {
        card,
        drawn: r.drawn,
        winRateDrawn,
        notDrawn: total - r.drawn,
        winRateNotDrawn,
        impact: winRateDrawn != null && winRateNotDrawn != null ? winRateDrawn - winRateNotDrawn : null,
        opened: r.opened,
        winRateOpened: share(r.openedW, r.opened),
        castGames: r.castGames,
        winRateCast: share(r.castW, r.castGames),
        casts: r.casts,
        stuck: r.stuck,
      }
    })
    .sort((a, b) => b.drawn - a.drawn || a.card.localeCompare(b.card))
  return { games: total, cards }
}

/** The cards cast most (the live app's "Most played"): by times cast, then games drawn, then name. */
export function mostPlayed(games: readonly MatchResult[], limit = 8): DeckCardStat[] {
  return deckCardStats(games).cards
    .filter((c) => c.casts > 0)
    .sort((a, b) => b.casts - a.casts || b.drawn - a.drawn || a.card.localeCompare(b.card))
    .slice(0, limit)
}

export interface DeckShape {
  /** Nonland copies at mana value 0, 1, … 5 and 6 or more. */
  curve: number[]
  total: number
  lands: number
  spells: number
  /** Nonland copies whose mana value isn't known (left out of the curve and the average). */
  unknown: number
  avgManaValue: number | null
  /** Each color's share of the colored spells (a two-color card counts half to each). */
  colors: { color: ManaColor; share: number }[]
}

/** The main deck's mana curve, average mana value and colors, as the live deck page's side panel. */
export function deckShape(deck: Pick<Deck, 'cards'>, manaValueOf: (c: CardEntry) => number | undefined = () => undefined): DeckShape {
  const curve = [0, 0, 0, 0, 0, 0, 0]
  const weight = new Map<ManaColor, number>()
  let total = 0, lands = 0, unknown = 0, sum = 0
  for (const c of deck.cards) {
    total += c.count
    if (c.type === 'land') {
      lands += c.count
      continue
    }
    for (const k of c.colors) weight.set(k, (weight.get(k) ?? 0) + c.count / c.colors.length)
    const mv = c.manaValue ?? manaValueOf(c)
    if (mv == null) {
      unknown += c.count
      continue
    }
    curve[Math.min(6, Math.max(0, Math.floor(mv)))] += c.count
    sum += mv * c.count
  }
  const spells = total - lands
  const colored = [...weight.values()].reduce((a, b) => a + b, 0)
  return {
    curve, total, lands, spells, unknown,
    avgManaValue: spells - unknown ? sum / (spells - unknown) : null,
    colors: MANA_ORDER.filter((k) => weight.get(k)).map((color) => ({ color, share: weight.get(color)! / colored })),
  }
}
