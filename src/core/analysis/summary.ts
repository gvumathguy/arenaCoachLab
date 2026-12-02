import type { MatchResult } from '../models'
import { avg, byDate, groupMatches, rate, won } from './util'
import { winRate } from '../stats'

export interface Summary {
  games: number
  matches: number
  gameWinRate: number | null
  matchWinRate: number | null
  onPlay: number | null
  onDraw: number | null
  /** Game 1 of Bo3 matches. */
  game1: number | null
  postBoard: number | null
  mulliganRate: number | null
  avgTurns: number | null
  avgMinutes: number | null
  streak: { kind: 'W' | 'L'; n: number } | null
  /** Newest first. */
  last10: boolean[]
}

export function summary(games: readonly MatchResult[]): Summary {
  const sorted = [...games].sort(byDate)
  const matches = groupMatches(games)
  const newest = [...sorted].reverse()
  let streak: Summary['streak'] = null
  if (newest.length) {
    const kind = newest[0].won ? 'W' : 'L'
    let n = 0
    while (n < newest.length && newest[n].won === newest[0].won) n++
    streak = { kind, n }
  }
  return {
    games: games.length,
    matches: matches.length,
    gameWinRate: rate(games, won),
    // Over decided matches: a draw is neither a win nor a loss.
    matchWinRate: winRate(games),
    onPlay: rate(games.filter((g) => g.onPlay), won),
    onDraw: rate(games.filter((g) => !g.onPlay), won),
    game1: rate(games.filter((g) => g.bo === 'Bo3' && g.gameNo === 1), won),
    postBoard: rate(games.filter((g) => g.postBoard), won),
    mulliganRate: rate(games, (g) => (g.keptCards ?? 7) < 7),
    avgTurns: avg(games.filter((g) => g.turns > 0).map((g) => g.turns)),
    avgMinutes: avg(games.flatMap((g) => (g.minutes == null ? [] : [g.minutes]))),
    streak,
    last10: newest.slice(0, 10).map(won),
  }
}
