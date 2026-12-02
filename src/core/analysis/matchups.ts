import type { MatchResult } from '../models'
import { rate, won } from './util'
import { winRate } from '../stats'
import { opponentLabel } from './formatProfile'

export interface Matchup { archetype: string; games: number; winRate: number | null; matchWinRate: number | null; postBoard: number | null }

export function matchups(games: readonly MatchResult[]): Matchup[] {
  const by = new Map<string, MatchResult[]>()
  for (const g of games) { const k = opponentLabel(g); by.set(k, [...(by.get(k) ?? []), g]) }
  return [...by.entries()]
    .map(([archetype, gs]) => ({
      archetype,
      games: gs.length,
      winRate: rate(gs, won),
      matchWinRate: winRate(gs),
      postBoard: rate(gs.filter((g) => g.postBoard), won),
    }))
    .sort((a, b) => b.games - a.games || a.archetype.localeCompare(b.archetype))
}
