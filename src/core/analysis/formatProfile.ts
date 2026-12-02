import { sortColors } from '../mana'
import { colorWords } from '../deckType'
import { MANA_ORDER, gameLength, type Deck, type ManaColor, type MatchResult } from '../models'
import { avg, byDate, groupMatches, letter, rate, won, type GameLetter } from './util'
import { record, winRate } from '../stats'

export interface Split {
  games: number
  winRate: number | null
}

/** One format's numbers: results, how games open, and who you face. */
export interface FormatProfile {
  games: number
  matches: number
  /** Match wins, losses and draws (a Bo3 counts once), as the old app and Arena count them. */
  wins: number
  losses: number
  draws: number
  /** Match win rate over decided matches (same as `matchWinRate`). */
  winRate: number | null
  matchWinRate: number | null
  /** Games won, of every game played. */
  gameWinRate: number | null
  bo1: Split
  /** Bo3 counted per match. */
  bo3: Split
  onPlay: Split
  onDraw: Split
  /** Your games by the colors of the deck you played (a two-color deck counts half to each). */
  colors: { color: ManaColor | 'C'; share: number }[]
  /** Games with turn-by-turn detail: mulligans and mana come only from these. */
  detailed: number
  mulligan: { rate: number; kept7: Split; mulled: Split } | null
  mana: { kind: 'normal' | 'screw' | 'flood' | 'both'; share: number; winRate: number | null }[] | null
  /** Most faced first: deck archetype when known, else the colors they showed. */
  /** `deckType`: the generic type under an MTGTop8 archetype name, when the label is one. */
  opponents: { label: string; deckType?: string; colors: ManaColor[]; games: number; winRate: number | null }[]
  avgTurns: number | null
  avgMinutes: number | null
  /** Newest first. */
  last10: GameLetter[]
}

const split = (gs: readonly MatchResult[]): Split => ({ games: gs.length, winRate: rate(gs, won) })

/**
 * What to call an opponent's deck, and the one key they are grouped by: the
 * archetype name, else the generic type ("Green-Black Midrange"), else the
 * colors of the cards they showed ("Green-Black").
 */
export function opponentLabel(g: MatchResult): string {
  if (g.opponentArchetype) return g.opponentArchetype
  if (g.opponentDeckType) return g.opponentDeckType
  return g.opponentColors.length ? colorWords(g.opponentColors) : 'Unknown deck'
}

/** The archetype name from the list (MTGTop8), or undefined. A label with no type under it is itself a generic type (demo data), not a name. */
export const archetypeName = (g: MatchResult): string | undefined => (g.opponentDeckType ? g.opponentArchetype : undefined)

/** The generic deck type ("Green-Black Midrange"; the colors alone when the style is unknown; '' when nothing was seen). */
export function opponentType(g: MatchResult): string {
  return g.opponentDeckType ?? g.opponentArchetype ?? (g.opponentColors.length ? colorWords(g.opponentColors) : '')
}

export function formatProfile(games: readonly MatchResult[], decks: readonly Deck[]): FormatProfile {
  const sorted = [...games].sort(byDate)
  const matches = groupMatches(games)
  const bo3 = matches.filter((m) => (m[0].bo ?? 'Bo1') === 'Bo3')
  const r = record(games)
  const deckOf = new Map(decks.map((d) => [d.id, d]))

  const colorGames = new Map<ManaColor | 'C', number>()
  for (const g of games) {
    const cs = sortColors(deckOf.get(g.deckId)?.colors ?? [])
    const keys: (ManaColor | 'C')[] = cs.length ? cs : ['C']
    for (const k of keys) colorGames.set(k, (colorGames.get(k) ?? 0) + 1 / keys.length)
  }
  const colors = [...MANA_ORDER, 'C' as const]
    .filter((c) => colorGames.get(c))
    .map((c) => ({ color: c, share: (colorGames.get(c) ?? 0) / games.length }))

  // Mulligans and mana only from games the log gave turn by turn (an older record would count as a smooth keep).
  const detail = games.filter((g) => g.landsByTurn?.length)
  const mulled = detail.filter((g) => (g.keptCards ?? 7) < 7)
  const kept7 = detail.filter((g) => (g.keptCards ?? 7) === 7)

  const byOpp = new Map<string, MatchResult[]>()
  for (const g of games) byOpp.set(opponentLabel(g), [...(byOpp.get(opponentLabel(g)) ?? []), g])
  const opponents = [...byOpp.entries()]
    .map(([label, gs]) => ({ label, ...(gs.find(archetypeName) ? { deckType: gs.find(archetypeName)!.opponentDeckType } : {}), colors: sortColors([...new Set(gs.flatMap((g) => g.opponentColors))]), games: gs.length, winRate: rate(gs, won) }))
    .sort((a, b) => Number(a.label === 'Unknown deck') - Number(b.label === 'Unknown deck') || b.games - a.games || a.label.localeCompare(b.label))

  return {
    games: games.length,
    matches: matches.length,
    wins: r.wins,
    losses: r.losses,
    draws: r.draws,
    winRate: winRate(games),
    gameWinRate: rate(games, won),
    matchWinRate: winRate(games),
    bo1: split(games.filter((g) => (g.bo ?? 'Bo1') === 'Bo1')),
    bo3: { games: bo3.length, winRate: winRate(bo3.flat()) },
    onPlay: split(games.filter((g) => g.onPlay)),
    onDraw: split(games.filter((g) => g.onPlay === false)),
    colors,
    detailed: detail.length,
    mulligan: detail.length ? { rate: mulled.length / detail.length, kept7: split(kept7), mulled: split(mulled) } : null,
    mana: detail.length
      ? (['normal', 'screw', 'flood', 'both'] as const).map((kind) => {
          const gs = detail.filter((g) => (g.mana ?? 'normal') === kind)
          return { kind, share: gs.length / detail.length, winRate: rate(gs, won) }
        })
      : null,
    opponents,
    avgTurns: avg(games.map(gameLength).filter((t) => t > 0)),
    avgMinutes: avg(games.map((g) => g.minutes).filter((m): m is number => m != null)),
    last10: [...sorted].reverse().slice(0, 10).map(letter),
  }
}
