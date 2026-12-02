import { gameLength, type MatchResult } from '../models'

export interface Moment { turn: number; text: string; tone: 'good' | 'bad' }

/** Turning points of one game from its timeline: first damage, board lead changes, big swings. */
export function moments(g: MatchResult): Moment[] {
  const tl = g.timeline
  if (!tl) return []
  const out: Moment[] = []
  const firstThem = tl.life.findIndex(([, t]) => t < 20)
  const firstYou = tl.life.findIndex(([y]) => y < 20)
  if (firstThem >= 0 && (firstYou < 0 || firstThem <= firstYou)) out.push({ turn: firstThem + 1, text: 'First blood: you hit first', tone: 'good' })
  else if (firstYou >= 0) out.push({ turn: firstYou + 1, text: 'First blood: they hit first', tone: 'bad' })
  let lead = 0
  tl.board.forEach(([y, t], i) => {
    const now = Math.sign(y - t)
    if (now !== 0 && now !== lead) { out.push({ turn: i + 1, text: now > 0 ? 'You took the board' : 'You fell behind on board', tone: now > 0 ? 'good' : 'bad' }); lead = now }
  })
  for (let i = 1; i < tl.life.length; i++) {
    const dy = tl.life[i - 1][0] - tl.life[i][0], dt = tl.life[i - 1][1] - tl.life[i][1]
    if (dt >= 6) out.push({ turn: i + 1, text: `You dealt ${dt}`, tone: 'good' })
    if (dy >= 6) out.push({ turn: i + 1, text: `You took ${dy}`, tone: 'bad' })
  }
  // The ending, on your last turn of the timeline (never a "turn 0" when there's no detail).
  const end = Math.max(g.turns, tl.life.length)
  if (end > 0) {
    const text = g.draw ? 'The game was a draw' : g.endReason === 'Concede' ? (g.won ? 'They conceded' : 'You conceded') : g.won ? 'You won the game' : 'They won the game'
    out.push({ turn: end, text, tone: g.won ? 'good' : 'bad' })
  }
  return out.sort((a, b) => a.turn - b.turn)
}

/** One plain line per game for the summary. */
/** The opening hand in words: "Mulliganed to 6 (1 mulligan)" or "Kept 7", and the opponent's mulligans. */
export function openingHandText(mulligans: number, oppMulligans: number): string {
  const mine = mulligans > 0 ? `Mulliganed to ${7 - mulligans} (${mulligans} ${mulligans === 1 ? 'mulligan' : 'mulligans'})` : 'Kept 7'
  return oppMulligans > 0 ? `${mine} · they mulliganed to ${7 - oppMulligans}` : mine
}

export function gameLine(g: MatchResult): string {
  const lands = g.landsByTurn ? g.landsByTurn[Math.min(3, g.turns - 1)] : null
  const mana = g.mana === 'screw' ? 'mana screw' : g.mana === 'flood' ? 'mana flood' : 'smooth mana'
  // In pairs, as players count (Arena's log counts each player's turn: its 19 is turn 10).
  const t = gameLength(g)
  const when = t > 0 ? ` on turn ${t}` : ''
  const how = g.endReason === 'Concede' ? (g.won ? ' (they conceded)' : ' (you conceded)') : g.endReason === 'Timeout' ? ' (on time)' : ''
  const detail = g.landsByTurn ? ` ${mana[0].toUpperCase() + mana.slice(1)}${lands != null ? `: ${lands} of your first ${Math.min(4, g.landsByTurn.length)} land drops` : ''}.` : g.turns ? '' : ' No turn-by-turn detail for this game.'
  return `${g.won ? 'Won' : g.draw ? 'Drew' : 'Lost'}${g.onPlay == null ? '' : ` on the ${g.onPlay ? 'play' : 'draw'}`}${when}${how}${g.keptCards != null && g.keptCards < 7 ? `, after a mulligan to ${g.keptCards}` : ''}.${detail}`
}

export function couldDoBetter(games: MatchResult[]): string[] {
  const out: string[] = []
  // Losses only: a drawn game isn't one.
  const lost = (g: MatchResult) => !g.won && !g.draw
  if (games.some((g) => lost(g) && g.mana === 'screw')) out.push('A loss came with mana screw: keep fewer one- and two-land hands on the play.')
  if (games.some((g) => lost(g) && (g.keptCards ?? 7) < 7)) out.push('A loss followed a mulligan: check the opening-hand advice for this deck.')
  if (games.some((g) => lost(g) && g.timeline && g.timeline.board.slice(0, 5).every(([y, t]) => y < t))) out.push('You were behind on board for the first five turns: lead with cheaper threats or blockers.')
  if (!out.length) out.push(games.every((g) => g.won) ? 'Clean match. Nothing obvious to change.' : 'No single cause stands out: these were close games.')
  return out
}
