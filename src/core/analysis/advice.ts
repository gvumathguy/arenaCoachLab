import type { Deck, MatchResult } from '../models'
import { hands } from './hands'
import { matchups } from './matchups'
import { summary } from './summary'

export interface Step { title: string; body: string; tone: 'fix' | 'good' | 'watch' }

const pct = (r: number | null) => (r == null ? '—' : `${Math.round(r * 100)}%`)

/** Up to three things to work on, most useful first. Plain sentences from the numbers. */
export function nextSteps(games: readonly MatchResult[], decks: readonly Deck[]): Step[] {
  if (!games.length) return [{ title: 'Play a few games first', body: 'Sync after a session and the next steps fill in from your games.', tone: 'watch' }]
  const s = summary(games)
  const m = matchups(games).filter((x) => x.games >= 8)
  const h = hands(games)
  const out: Step[] = []
  const worst = [...m].sort((a, b) => (a.winRate ?? 1) - (b.winRate ?? 1))[0]
  if (worst && (worst.winRate ?? 1) < 0.45) out.push({ title: `Plan for ${worst.archetype}`, body: `You win ${pct(worst.winRate)} of ${worst.games} games against it. Add early interaction or sideboard for it.`, tone: 'fix' })
  if (s.onPlay != null && s.onDraw != null && s.onPlay - s.onDraw > 0.12) out.push({ title: 'Shore up games on the draw', body: `On the play you win ${pct(s.onPlay)}, on the draw ${pct(s.onDraw)}. Keep cheaper hands on the draw.`, tone: 'watch' })
  const screw = h.screwFlood.find((x) => x.kind === 'screw')!
  if (screw.share > 0.07) out.push({ title: 'Mulligan more two-landers', body: `Mana screw hit ${pct(screw.share)} of games and you won ${pct(screw.winRate)} of those.`, tone: 'watch' })
  const best = [...m].sort((a, b) => (b.winRate ?? 0) - (a.winRate ?? 0))[0]
  if (best && (best.winRate ?? 0) >= 0.6) out.push({ title: `Keep queueing into ${best.archetype}`, body: `Your best matchup: ${pct(best.winRate)} over ${best.games} games.`, tone: 'good' })
  if (!out.length) out.push({ title: 'Nothing urgent', body: `${decks.length} decks tracked; win rate ${pct(s.gameWinRate)}. Keep playing to sharpen the advice.`, tone: 'good' })
  return out.slice(0, 3)
}

export function deckHealth(games: readonly MatchResult[]): { good: string[]; watch: string[] } {
  const good: string[] = [], watch: string[] = []
  if (!games.length) return { good, watch }
  const s = summary(games)
  const m = matchups(games).filter((x) => x.games >= 4)
  if ((s.gameWinRate ?? 0) >= 0.55) good.push(`Winning ${pct(s.gameWinRate)} of ${s.games} games.`)
  else if ((s.gameWinRate ?? 0) < 0.45) watch.push(`Winning only ${pct(s.gameWinRate)} of ${s.games} games.`)
  if ((s.onPlay ?? 0) >= 0.6) good.push(`On the play: ${pct(s.onPlay)}.`)
  const best = [...m].sort((a, b) => (b.winRate ?? 0) - (a.winRate ?? 0))[0]
  const worst = [...m].sort((a, b) => (a.winRate ?? 1) - (b.winRate ?? 1))[0]
  if (best && (best.winRate ?? 0) >= 0.6) good.push(`${best.archetype}: ${pct(best.winRate)}.`)
  if (worst && worst !== best && (worst.winRate ?? 1) < 0.45) watch.push(`${worst.archetype}: ${pct(worst.winRate)}.`)
  if (s.postBoard != null && s.game1 != null && s.postBoard < s.game1 - 0.1) watch.push(`Worse after sideboarding (${pct(s.postBoard)} vs ${pct(s.game1)} in game 1).`)
  if (!good.length && !watch.length) good.push('No clear strengths or weak spots yet.')
  return { good, watch }
}
