import { MANA_ORDER, type CardEntry, type Deck, type DeckSnapshot, type ManaColor, type MatchResult } from '../models'

/**
 * One card's numbers in a deck's games, as the live app's `Metrics.cardStats`, `openerImpact`
 * and `deadCards` define them. Only games with card detail count (a match the log gave just a
 * result for says nothing about what was drawn).
 */
export interface DeckCardStat {
  card: string
  /** Games it could have been in: drawn, or in that game's list (every game, where the log kept no list). */
  available: number
  /** Games it was in the opening hand or drawn. */
  drawn: number
  winRateDrawn: number | null
  /** Available games it was not drawn in. */
  notDrawn: number
  winRateNotDrawn: number | null
  /** Win rate when drawn minus win rate when not; null with fewer than `MIN_NOT_DRAWN` games on the not-drawn side. */
  impact: number | null
  /** Games it was in the kept opening hand. */
  opened: number
  winRateOpened: number | null
  /** Games it was cast in. */
  castGames: number
  winRateCast: number | null
  /** Every cast (a recast counts again). */
  casts: number
  /** Games it was drawn and never cast, among the games that recorded casts. */
  stuck: number
}

/** The live app's sample sizes: a rate on a deck-list row, an opening-hand rate, a keep or cut suggestion. */
export const MIN_DRAWN_SHOWN = 4
export const MIN_OPENED_SHOWN = 3
export const MIN_DRAWN_ADVICE = 5
/** A card "clearly" helps or hurts from this gap between drawn and not drawn. */
export const IMPACT_GAP = 0.08
/**
 * Under `STEADY_DRAWN` games drawn, a cut needs the wider gap and says how few games it rests on.
 * The live app cuts at 5 games and 8 points whatever the count; the Lab asks for more on purpose.
 */
export const STEADY_DRAWN = 10
export const EARLY_GAP = 0.15
/** Games a card must be missing from (of those it could have been in) before drawn is compared with not drawn. */
export const MIN_NOT_DRAWN = 3
/** Rates are compared with this tolerance, so a gap of exactly the threshold counts (0.42 - 0.5 is not -0.08 in floating point). */
export const EPS = 1e-9

/** A deck's card numbers over its games. */
export interface DeckStats {
  /** Decided games with card detail (a drawn game is neither a win nor a loss, so it is left out). */
  games: number
  wins: number
  /** Of those, the games that also recorded casts, and the opening hand (games saved by an older build have neither). */
  castKnown: number
  openingKnown: number
  cards: DeckCardStat[]
}

const share = (wins: number, of: number) => (of ? wins / of : null)

/**
 * `nameOf`: a list entry's card name (lists hold Arena ids), to tell which games a card could
 * have been in. Without it, or for games with no list, every game counts.
 */
export function deckCardStats(games: readonly MatchResult[], nameOf?: (id: number | string) => string): DeckStats {
  const detailed = games.filter((x) => x.drawn !== undefined && !x.draw)
  // Each match's list, from its first game: main deck and sideboard by name.
  const lists = new Map<string, { main: Set<string>; side: Set<string> }>()
  if (nameOf) {
    for (const x of games) {
      if (!x.list) continue
      const names = (l: DeckSnapshot['main'] | undefined) => new Set((l ?? []).map(([id]) => nameOf(id)))
      lists.set(x.matchId ?? x.id, { main: names(x.list.main), side: names(x.list.side) })
    }
  }
  /** The cards this game's deck could hold, or null when the log kept no list for its match. */
  const pool = (x: MatchResult): Set<string> | null => {
    const l = lists.get(x.matchId ?? x.id)
    if (!l) return null
    if (!x.postBoard) return l.main
    // After sideboarding: what was brought in when the log says, else anything in the 75.
    return new Set([...l.main, ...(x.sideboard ? x.sideboard.in : l.side)])
  }
  type Row = { drawn: number; drawnW: number; avail: number; availW: number; partial: boolean; opened: number; openedW: number; castGames: number; castW: number; casts: number; stuck: number }
  const by = new Map<string, Row>()
  const row = (card: string) => {
    let r = by.get(card)
    if (!r) by.set(card, (r = { drawn: 0, drawnW: 0, avail: 0, availW: 0, partial: false, opened: 0, openedW: 0, castGames: 0, castW: 0, casts: 0, stuck: 0 }))
    return r
  }
  let wins = 0, castKnown = 0, openingKnown = 0
  const pools: (Set<string> | null)[] = []
  for (const x of detailed) {
    const w = x.won ? 1 : 0
    wins += w
    if (x.cast) castKnown++
    if (x.opening) openingKnown++
    pools.push(pool(x))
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
  // The games each card could have been in: drawn there, or in that game's list.
  detailed.forEach((x, i) => {
    const p = pools[i]
    const w = x.won ? 1 : 0
    const drawn = new Set(x.drawn)
    for (const [card, r] of by) {
      if (p && !p.has(card) && !drawn.has(card)) continue
      r.avail++
      r.availW += w
    }
  })
  const cards = [...by.entries()]
    .map(([card, r]): DeckCardStat => {
      const notDrawn = r.avail - r.drawn
      const winRateDrawn = share(r.drawnW, r.drawn)
      const winRateNotDrawn = share(r.availW - r.drawnW, notDrawn)
      return {
        card,
        available: r.avail,
        drawn: r.drawn,
        winRateDrawn,
        notDrawn,
        winRateNotDrawn,
        impact: winRateDrawn != null && winRateNotDrawn != null && notDrawn >= MIN_NOT_DRAWN ? winRateDrawn - winRateNotDrawn : null,
        opened: r.opened,
        winRateOpened: share(r.openedW, r.opened),
        castGames: r.castGames,
        winRateCast: share(r.castW, r.castGames),
        casts: r.casts,
        stuck: r.stuck,
      }
    })
    .sort((a, b) => b.drawn - a.drawn || a.card.localeCompare(b.card))
  return { games: detailed.length, wins, castKnown, openingKnown, cards }
}

/** The cards cast most (the live app's "Most played"): by times cast, then games drawn, then name. */
export function mostPlayed(stats: DeckStats, limit = 8): DeckCardStat[] {
  return stats.cards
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
