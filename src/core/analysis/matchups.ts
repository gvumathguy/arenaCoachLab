import type { MatchResult } from '../models'
import { rate, won } from './util'
import { winRate } from '../stats'
import { archetypeName, opponentLabel } from './formatProfile'

/** `archetype`: the opponent's label, the key they are grouped by. `deckType`: the generic type under an MTGTop8 archetype name ("Green-Black Midrange"); unset when `archetype` already is the generic label. */
export interface Matchup {
  archetype: string; deckType?: string; games: number; winRate: number | null; matchWinRate: number | null; postBoard: number | null
  /** Games won, lost and drawn, and how many were played after sideboarding (the games behind `postBoard`). */
  wins: number; losses: number; draws: number; postBoardGames: number
}

export function matchups(games: readonly MatchResult[]): Matchup[] {
  const by = new Map<string, MatchResult[]>()
  for (const g of games) { const k = opponentLabel(g); by.set(k, [...(by.get(k) ?? []), g]) }
  return [...by.entries()]
    .map(([archetype, gs]) => ({
      archetype,
      ...(gs.find(archetypeName) ? { deckType: gs.find(archetypeName)!.opponentDeckType } : {}),
      games: gs.length,
      winRate: rate(gs, won),
      matchWinRate: winRate(gs),
      postBoard: rate(gs.filter((g) => g.postBoard), won),
      wins: gs.filter(won).length,
      losses: gs.filter((g) => !g.won && !g.draw).length,
      draws: gs.filter((g) => g.draw).length,
      postBoardGames: gs.filter((g) => g.postBoard).length,
    }))
    .sort((a, b) => b.games - a.games || a.archetype.localeCompare(b.archetype))
}
