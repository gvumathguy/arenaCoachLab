import type { GameReplay, ReplayTurn } from '../log/gameLog'

export type FlagKind = 'missed-land' | 'castable-left' | 'risky-keep' | 'stuck-on-lands' | 'flooded'

export interface PlayFlag {
  kind: FlagKind
  /** Arena's turn number (the replay's turn). */
  turn: number
  /** 'check': worth a look, maybe a misplay. 'note': context, not a mistake. */
  tone: 'check' | 'note'
  text: string
  /** Cards the flag is about (to name and preview). */
  cards?: number[]
}

/** What the flags need to know about a card. */
export interface FlagCards {
  isLand(grpId: number): boolean
  name(grpId: number): string
}

const list = (names: string[]) => (names.length <= 2 ? names.join(' and ') : `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}`)

/**
 * Rule-based checks on one game's replay, using only what the player knew.
 * Each is a prompt to look again, not a verdict: the replay shows the turn.
 * - A land drop missed while Arena offered a land (or one sat in hand).
 * - A turn ended while Arena marked sorcery-speed spells castable (instants
 *   are left out; holding those is often the plan).
 * - Keeping seven with 0–1 or 6–7 lands.
 * - Stuck on lands, or flooded (context for the result, not a misplay).
 */
export function playFlags(r: GameReplay, cards: FlagCards): PlayFlag[] {
  const out: PlayFlag[] = []
  if (r.mulligans === 0 && r.openingHand.length === 7 && (r.openingLands <= 1 || r.openingLands >= 6)) {
    out.push({ kind: 'risky-keep', turn: r.turns[0]?.turn ?? 1, tone: 'check', text: `Kept seven with ${r.openingLands} ${r.openingLands === 1 ? 'land' : 'lands'}. Hands like that lose more often than a mulligan to six.` })
  }
  const mine = r.turns.filter((t) => t.mine)
  mine.forEach((t, i) => {
    const playedLand = t.events.some((e) => e.who === 'me' && e.kind === 'land')
    const landInHand = t.hand.some((id) => cards.isLand(id))
    // A concession or a lethal hit on this turn: what was left undone doesn't matter.
    const last = t === r.turns[r.turns.length - 1]
    if (!playedLand && !last && (t.offered ? t.offered.land : landInHand)) {
      out.push({ kind: 'missed-land', turn: t.turn, tone: 'check', text: t.offered ? 'Arena offered a land to play and none was played this turn.' : 'A land stayed in your hand and none was played this turn.' })
    }
    const castable = [...new Set(t.offered?.castable ?? [])].filter((id) => !cards.isLand(id))
    if (castable.length && !last) {
      out.push({ kind: 'castable-left', turn: t.turn, tone: 'check', cards: castable, text: `Ended the turn with ${list(castable.map((id) => cards.name(id)))} castable (Arena marked ${castable.length === 1 ? 'it' : 'them'} playable). If you held ${castable.length === 1 ? 'it' : 'them'} on purpose, ignore this.` })
    }
    const lands = landsOf(t)
    if (i === 3 && lands < 3 && !landInHand) out.push({ kind: 'stuck-on-lands', turn: t.turn, tone: 'note', text: `Stuck on ${lands} ${lands === 1 ? 'land' : 'lands'} on your fourth turn with none in hand.` })
    if (i >= 5 && lands >= 7 && t.hand.length > 0 && t.hand.every((id) => cards.isLand(id)) && !out.some((f) => f.kind === 'flooded')) {
      out.push({ kind: 'flooded', turn: t.turn, tone: 'note', text: `Flooded: ${lands} lands in play and only lands in hand.` })
    }
  })
  return out.sort((a, b) => a.turn - b.turn)
}

const landsOf = (t: ReplayTurn) => t.battlefield[0].filter((c) => c.land).length

/** Flag counts across games, for a summary line. */
export function flagSummary(flags: PlayFlag[]): string | null {
  const n = (k: FlagKind) => flags.filter((f) => f.kind === k).length
  const parts: string[] = []
  if (n('missed-land')) parts.push(`${n('missed-land')} missed land ${n('missed-land') === 1 ? 'drop' : 'drops'}`)
  if (n('castable-left')) parts.push(`${n('castable-left')} ${n('castable-left') === 1 ? 'turn' : 'turns'} ended with spells castable`)
  if (n('risky-keep')) parts.push('a risky keep')
  return parts.length ? `Worth a look: ${list(parts)}.` : null
}
