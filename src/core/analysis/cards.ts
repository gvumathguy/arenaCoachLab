import type { MatchResult } from '../models'
import { rate, won } from './util'

export interface CardStat { card: string; drawn: number; winRateWhenDrawn: number | null }

/** Minimum draws before a card is named best or trouble. */
export const MIN_DRAWS = 5

export function cardStats(games: readonly MatchResult[]): CardStat[] {
  const by = new Map<string, MatchResult[]>()
  for (const g of games) for (const c of g.drawn ?? []) by.set(c, [...(by.get(c) ?? []), g])
  return [...by.entries()].map(([card, gs]) => ({ card, drawn: gs.length, winRateWhenDrawn: rate(gs, won) }))
    .sort((a, b) => b.drawn - a.drawn || a.card.localeCompare(b.card))
}

const eligible = (games: readonly MatchResult[]) => cardStats(games).filter((c) => c.drawn >= MIN_DRAWS)
export const bestCard = (games: readonly MatchResult[]): CardStat | null =>
  eligible(games).sort((a, b) => (b.winRateWhenDrawn ?? 0) - (a.winRateWhenDrawn ?? 0))[0] ?? null
export const troubleCard = (games: readonly MatchResult[]): CardStat | null =>
  eligible(games).sort((a, b) => (a.winRateWhenDrawn ?? 0) - (b.winRateWhenDrawn ?? 0))[0] ?? null
