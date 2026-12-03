import type { Deck, MatchResult } from '../models'
import { hands } from './hands'
import { flagRate, MIN, pickFlags, rateStrength } from './highlight'
import { matchups, type Matchup } from './matchups'
import { summary } from './summary'

export interface Step { title: string; body: string; tone: 'fix' | 'good' | 'watch' }

const pct = (r: number | null) => (r == null ? '—' : `${Math.round(r * 100)}%`)

/**
 * The strongest standout and the clearest needs-work matchup by the stat-highlight rule
 * (8 games, 80% interval clear of even), so Next steps, Deck health, the Coach's starters and the
 * Matchups chips all agree. "Unknown deck" is never named.
 */
export function flaggedMatchups(games: readonly MatchResult[]): { best: Matchup | null; worst: Matchup | null } {
  const m = matchups(games).filter((x) => x.archetype !== 'Unknown deck')
  const flags = pickFlags(m, (x) => flagRate(x.wins, x.games, MIN.matchup), (x) => rateStrength(x.wins, x.games))
  return { best: m.find((x) => flags.get(x) === 'standout') ?? null, worst: m.find((x) => flags.get(x) === 'weak') ?? null }
}

/** Up to three things to work on, most useful first. Plain sentences from the numbers. */
export function nextSteps(games: readonly MatchResult[], decks: readonly Deck[]): Step[] {
  if (!games.length) return [{ title: 'Play a few games first', body: 'Sync after a session and the next steps fill in from your games.', tone: 'watch' }]
  const s = summary(games)
  const { best, worst } = flaggedMatchups(games)
  const h = hands(games)
  const out: Step[] = []
  if (worst) out.push({ title: `Plan for ${worst.archetype}`, body: `You win ${pct(worst.winRate)} of ${worst.games} games against it. Add early interaction or sideboard for it.`, tone: 'fix' })
  if (s.onPlay != null && s.onDraw != null && s.onPlay - s.onDraw > 0.12) out.push({ title: 'Shore up games on the draw', body: `On the play you win ${pct(s.onPlay)}, on the draw ${pct(s.onDraw)}. Keep cheaper hands on the draw.`, tone: 'watch' })
  const screw = h.screwFlood.find((x) => x.kind === 'screw')!
  if (screw.share > 0.07) out.push({ title: 'Mulligan more two-landers', body: `Mana screw hit ${pct(screw.share)} of games and you won ${pct(screw.winRate)} of those.`, tone: 'watch' })
  if (best) out.push({ title: `Keep queueing into ${best.archetype}`, body: `Your best matchup: ${pct(best.winRate)} over ${best.games} games.`, tone: 'good' })
  if (!out.length) out.push({ title: 'Nothing urgent', body: `${decks.length} decks tracked; win rate ${pct(s.gameWinRate)}. Keep playing to sharpen the advice.`, tone: 'good' })
  return out.slice(0, 3)
}

export function deckHealth(games: readonly MatchResult[]): { good: string[]; watch: string[] } {
  const good: string[] = [], watch: string[] = []
  if (!games.length) return { good, watch }
  const s = summary(games)
  // The deck's games and its matchups by the stat-highlight rule (20 games; 8 against one type).
  const wins = games.filter((g) => g.won).length
  const overall = flagRate(wins, games.length, MIN.deck)
  if (overall === 'standout') good.push(`Winning ${pct(s.gameWinRate)} of ${s.games} games.`)
  else if (overall === 'weak') watch.push(`Winning only ${pct(s.gameWinRate)} of ${s.games} games.`)
  const onPlay = games.filter((g) => g.onPlay)
  if (flagRate(onPlay.filter((g) => g.won).length, onPlay.length, MIN.split) === 'standout') good.push(`On the play: ${pct(s.onPlay)}.`)
  const { best, worst } = flaggedMatchups(games)
  if (best) good.push(`${best.archetype}: ${pct(best.winRate)}.`)
  if (worst) watch.push(`${worst.archetype}: ${pct(worst.winRate)}.`)
  if (s.postBoard != null && s.game1 != null && s.postBoard < s.game1 - 0.1) watch.push(`Worse after sideboarding (${pct(s.postBoard)} vs ${pct(s.game1)} in game 1).`)
  if (!good.length && !watch.length) good.push('No clear strengths or weak spots yet.')
  return { good, watch }
}
