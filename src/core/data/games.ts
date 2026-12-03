import type { Bo, Deck, DeckSnapshot, ManaColor, MatchResult } from '../models'
import { hashSeed, int, mulberry32, pick } from '../rand'
import { deckTypeName, type DeckStyle } from '../deckType'
import { demoOpponentCards } from './opponents'

/** Opponent decks by colors, as generic deck types ("Green-Black Midrange"). Where the cards they show match an MTGTop8 archetype, that name is shown instead. */
export const ARCHETYPES: { colors: ManaColor[]; name: string }[] = ([
  [['R'], 'Aggro'],
  [['U', 'B'], 'Control'],
  [['W'], 'Aggro'],
  [['B', 'G'], 'Midrange'],
  [['U', 'R'], 'Tempo'],
  [['G'], 'Aggro'],
  [['W', 'B'], 'Midrange'],
  [['R', 'G'], 'Ramp'],
] as [ManaColor[], DeckStyle][]).map(([colors, style]) => ({ colors, name: deckTypeName(colors, style) }))
const archetypeFor = (colors: ManaColor[]) =>
  ARCHETYPES.find((a) => a.colors.join('') === colors.join(''))?.name ?? 'Unknown deck'

/** Invented sideboard cards a deck brings in after game 1. */
export const DEMO_SIDEBOARD = ['Quiet Reprisal', 'Ward of Salt', 'Shatter Glass', 'Lingering Hex', 'Second Dawn', 'Grave Tithe']

/** Spread `total` over `n` steps, heavier late, as whole numbers. */
function spread(rand: () => number, total: number, n: number): number[] {
  const w = Array.from({ length: n }, (_, i) => (0.4 + rand()) * (1 + i / n))
  const sum = w.reduce((a, b) => a + b, 0)
  const raw = w.map((x) => (x / sum) * total)
  const out = raw.map(Math.floor)
  let rest = total - out.reduce((a, b) => a + b, 0)
  for (let i = n - 1; rest > 0; i = (i - 1 + n) % n, rest--) out[i]++
  return out
}

/** Fills in the detail of a game from its own id, so `won`, `turns` and the rest never change. */
export function enrich(m: MatchResult, deck: Deck, extra: Partial<MatchResult> = {}): MatchResult {
  const rand = mulberry32(hashSeed(m.id))
  const turns = m.turns
  const won = m.won

  // Mulligans: most hands are kept at 7.
  // Losses come more often from mulligans and from hands with too few or too many lands.
  const r = rand()
  const keptCards: 7 | 6 | 5 = won ? (r < 0.88 ? 7 : r < 0.98 ? 6 : 5) : (r < 0.76 ? 7 : r < 0.95 ? 6 : 5)
  let landsInOpener = Math.max(0, Math.min(keptCards, Math.round(2.8 + (rand() - 0.5) * 2.4 - (7 - keptCards) * 0.4)))
  const skew = rand()
  if (!won && skew < 0.3) landsInOpener = skew < 0.2 ? 1 : 5
  if (won && (landsInOpener <= 1 || landsInOpener >= 5) && skew < 0.6) landsInOpener = 3

  // Land drops: losers miss a few more.
  const landsByTurn: number[] = []
  let lands = landsInOpener > 0 ? 1 : 0
  for (let t = 0; t < turns; t++) {
    if (t > 0 && rand() < (t < 4 ? (won ? 0.88 : 0.76) : 0.5)) lands++
    landsByTurn.push(Math.max(lands, t === 0 ? lands : landsByTurn[t - 1]))
  }
  const missedEarly = Math.min(4, turns) - landsByTurn[Math.min(3, turns - 1)]
  const screw = missedEarly >= 2
  const flood = turns >= 6 && landsByTurn[turns - 1] >= Math.ceil(turns * 0.85)
  const mana = screw && flood ? 'both' : screw ? 'screw' : flood ? 'flood' : 'normal'

  // Life: the loser reaches 0 on the last turn, the winner keeps some.
  const loserEnd = -int(rand, 0, 3)
  const winnerEnd = int(rand, 3, 18)
  const youDrop = spread(rand, 20 - (won ? winnerEnd : loserEnd), turns)
  const themDrop = spread(rand, 20 - (won ? loserEnd : winnerEnd), turns)
  const life: [number, number][] = []
  let you = 20, them = 20
  for (let t = 0; t < turns; t++) { you -= youDrop[t]; them -= themDrop[t]; life.push([you, them]) }

  // Board power and hand size, roughly following who is ahead.
  const board: [number, number][] = []
  const hand: [number, number][] = []
  let yb = 0, tb = 0, yh: number = keptCards, th = 7
  for (let t = 0; t < turns; t++) {
    // The winner usually builds the bigger board.
    yb = Math.max(0, yb + (won ? int(rand, -1, 4) : int(rand, -2, 2))); tb = Math.max(0, tb + (won ? int(rand, -2, 2) : int(rand, -1, 4)))
    yh = Math.max(0, Math.min(8, yh + 1 - int(rand, 0, 2))); th = Math.max(0, Math.min(8, th + 1 - int(rand, 0, 2)))
    board.push([yb, tb]); hand.push([yh, th])
  }

  const nonland = deck.cards.filter((c) => c.type !== 'land')
  const drawn = new Set<string>()
  const draws = Math.min(nonland.length, keptCards - landsInOpener + Math.ceil(turns * 0.6))
  for (let i = 0; i < draws; i++) drawn.add(pick(rand, nonland).name)

  // Opening hand, casts and the list the match began with: from their own random stream, so nothing above moves.
  const cardRand = mulberry32(hashSeed(`${m.id}:cards`))
  const opening = [...drawn].slice(0, Math.max(0, keptCards - landsInOpener))
  const landsAtEnd = landsByTurn[turns - 1] ?? 0
  const mvOf = (name: string) => 1 + (hashSeed(name) % 5)
  const cast = [...drawn].filter((name) => mvOf(name) <= landsAtEnd && cardRand() < 0.85)
  const firstGame = (extra.gameNo ?? 1) === 1
  const versioned = firstGame && deck.format !== 'Limited' && deck.format !== 'Brawl'

  const minutes = Math.round((turns * 1.15 + rand() * 4 + 2) * 10) / 10
  const postBoard = extra.postBoard ?? false
  // Cards the opponent showed, from their own random stream (Limited opponents stay color names).
  const oppCards = deck.format === 'Limited' ? undefined : demoOpponentCards(deck.format, m.opponentColors, m.id)
  return {
    ...m,
    matchId: m.id,
    bo: 'Bo1',
    gameNo: 1,
    postBoard: false,
    minutes,
    keptCards,
    landsInOpener,
    landsByTurn,
    opponentArchetype: archetypeFor(m.opponentColors),
    ...(oppCards ? { opponentCards: oppCards } : {}),
    drawn: [...drawn],
    opening,
    cast,
    ...(versioned ? { list: demoList(deck, m.playedAt) } : {}),
    timeline: { life, board, hand },
    mana,
    ...(postBoard ? { sideboard: { in: [pick(rand, DEMO_SIDEBOARD), pick(rand, DEMO_SIDEBOARD)], out: [pick(rand, nonland).name, pick(rand, nonland).name] } } : {}),
    ...extra,
  }
}

/** Demo decks were edited once, on this day: games before it were played with the earlier list. */
export const DEMO_EDIT_AT = '2026-11-12T00:00:00.000Z'

/** The list a demo match began with (card names stand in for Arena ids): before the edit, two copies of the last spell were another card. */
function demoList(deck: Deck, playedAt: string): DeckSnapshot {
  const main = deck.cards.map((c): [string, number] => [c.name, c.count])
  if (playedAt >= DEMO_EDIT_AT) return { main }
  const last = [...deck.cards].reverse().find((c) => c.type !== 'land' && c.count >= 2)
  if (!last) return { main }
  return { main: [...main.map(([n, k]): [string, number] => [n, n === last.name ? k - 2 : k]).filter(([, k]) => k > 0), ['Borrowed Time', 2]] }
}

const OPP_COLORS = ARCHETYPES.map((a) => a.colors)

interface GenOpts {
  deck: Deck
  /** Target game win rate. */
  bias: number
  /** Matches to generate (a Bo3 match is 2–3 games). */
  matches: number
  /** Share of matches that are Bo3. */
  bo3Share: number
  startIso: string
  days: number
  seed: number
}

/** New decks' games: Bo1 games and Bo3 matches spread over a date range. */
export function generateGames(o: GenOpts): MatchResult[] {
  const rand = mulberry32(o.seed)
  const start = Date.parse(o.startIso)
  const out: MatchResult[] = []
  for (let i = 0; i < o.matches; i++) {
    const at = start + Math.floor(rand() * o.days * 24) * 3_600_000
    const opp = pick(rand, OPP_COLORS)
    const bo: Bo = rand() < o.bo3Share ? 'Bo3' : 'Bo1'
    const matchId = `g-${o.deck.id}-${i}`
    const firstOnPlay = rand() < 0.5
    let w = 0, l = 0, n = 0
    do {
      n++
      const won = rand() < o.bias
      won ? w++ : l++
      const base: MatchResult = {
        id: bo === 'Bo1' ? matchId : `${matchId}-g${n}`,
        deckId: o.deck.id,
        playedAt: new Date(at + (n - 1) * 15 * 60_000).toISOString(),
        won,
        opponentColors: opp,
        // The loser of a game chooses to play first next game.
        onPlay: n === 1 ? firstOnPlay : !out[out.length - 1].won,
        turns: 5 + Math.floor(rand() * 9),
      }
      out.push(enrich(base, o.deck, { matchId, bo, gameNo: n as 1 | 2 | 3, postBoard: n > 1 }))
    } while (bo === 'Bo3' && w < 2 && l < 2)
  }
  return out
}

/** One Limited run's games in order, ending on the 7th win or 3rd loss (or mid-run when active). */
export function runGames(deck: Deck, runId: string, results: boolean[], startIso: string, seed: number): MatchResult[] {
  const rand = mulberry32(seed)
  let at = Date.parse(startIso)
  return results.map((won, i) => {
    at += int(rand, 1, 20) * 3_600_000
    const base: MatchResult = {
      id: `${runId}-${i}`,
      deckId: deck.id,
      playedAt: new Date(at).toISOString(),
      won,
      opponentColors: pick(rand, OPP_COLORS),
      onPlay: rand() < 0.5,
      turns: 6 + Math.floor(rand() * 8),
    }
    return enrich(base, deck, { runId })
  })
}
