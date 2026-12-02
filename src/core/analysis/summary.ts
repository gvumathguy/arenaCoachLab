import type { MatchResult } from '../models'
import { avg, byDate, groupMatches, hasHand, letter, matchOutcome, rate, won, type GameLetter } from './util'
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
  /** Matches won or lost in a row, newest back (a Bo3 counts once); null after a draw or with no games. */
  streak: { kind: 'W' | 'L'; n: number } | null
  /** Newest first. */
  last10: GameLetter[]
}

export function summary(games: readonly MatchResult[]): Summary {
  const sorted = [...games].sort(byDate)
  const matches = groupMatches(games)
  const newest = [...sorted].reverse()
  // Match wins or losses in a row, as the old app counts (a Bo3 is one result); a drawn match ends
  // a streak (and the newest match being a draw means none).
  let streak: Summary['streak'] = null
  const outcomes = [...matches].reverse().map(matchOutcome)
  if (outcomes.length && outcomes[0] !== 'draw') {
    let n = 0
    while (n < outcomes.length && outcomes[n] === outcomes[0]) n++
    streak = { kind: outcomes[0] === 'win' ? 'W' : 'L', n }
  }
  return {
    games: games.length,
    matches: matches.length,
    gameWinRate: rate(games, won),
    // Over decided matches: a draw is neither a win nor a loss.
    matchWinRate: winRate(games),
    onPlay: rate(games.filter((g) => g.onPlay), won),
    onDraw: rate(games.filter((g) => g.onPlay === false), won),
    game1: rate(games.filter((g) => g.bo === 'Bo3' && g.gameNo === 1), won),
    postBoard: rate(games.filter((g) => g.postBoard), won),
    // Only games with a kept hand (one conceded at the mulligan prompt, or filled in from the room, has none).
    mulliganRate: rate(games.filter(hasHand), (g) => (g.keptCards ?? 7) < 7),
    avgTurns: avg(games.filter((g) => g.turns > 0).map((g) => g.turns)),
    avgMinutes: avg(games.flatMap((g) => (g.minutes == null ? [] : [g.minutes]))),
    streak,
    last10: newest.slice(0, 10).map(letter),
  }
}
