import type { MatchResult } from '../models'
import { MIN } from './highlight'
import { rate, won } from './util'

export interface CardStat { card: string; drawn: number; wins: number; winRateWhenDrawn: number | null }

/** Draws before a card's row reads as more than loose (the Cards table). */
export const MIN_DRAWS = 5
/** Games drawn before a card can be named best or trouble (the stat-highlight card minimum). */
export const MIN_DRAWS_PICK = MIN.card

export function cardStats(games: readonly MatchResult[]): CardStat[] {
  const by = new Map<string, MatchResult[]>()
  for (const g of games) for (const c of g.drawn ?? []) by.set(c, [...(by.get(c) ?? []), g])
  return [...by.entries()].map(([card, gs]) => ({ card, drawn: gs.length, wins: gs.filter(won).length, winRateWhenDrawn: rate(gs, won) }))
    .sort((a, b) => b.drawn - a.drawn || a.card.localeCompare(b.card))
}

const eligible = (games: readonly MatchResult[], min: number) => cardStats(games).filter((c) => c.drawn >= min)
export const bestCard = (games: readonly MatchResult[], min = MIN_DRAWS_PICK): CardStat | null =>
  eligible(games, min).sort((a, b) => (b.winRateWhenDrawn ?? 0) - (a.winRateWhenDrawn ?? 0))[0] ?? null
export const troubleCard = (games: readonly MatchResult[], min = MIN_DRAWS_PICK): CardStat | null =>
  eligible(games, min).sort((a, b) => (a.winRateWhenDrawn ?? 0) - (b.winRateWhenDrawn ?? 0))[0] ?? null
