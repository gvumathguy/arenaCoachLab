import type { GameReplay, ReplayTurn } from '../log/gameLog'
import type { DeckRole } from './deckRole'

export type FlagKind = 'missed-land' | 'castable-left' | 'held-up-mana' | 'risky-keep' | 'stuck-on-lands' | 'flooded'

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
  /** Instant timing (an instant, or a card with flash): holding it is a plan, never "castable but not cast". */
  isInstant?(grpId: number): boolean
}

const list = (names: string[]) => (names.length <= 2 ? names.join(' and ') : `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}`)

/**
 * Rule-based checks on one game's replay, using only what the player knew.
 * Each is a prompt to look again, not a verdict: the replay shows the turn.
 * - A land drop missed while Arena offered a land (or one sat in hand).
 * - A turn ended while Arena marked sorcery-speed spells castable, and the
 *   mana wasn't used on their turn either. Instants never count; if you cast
 *   something on their turn (a held Consult the Star Charts, a counterspell)
 *   the hold was the plan and nothing is flagged; if you held an instant they
 *   gave you no reason to use, it's a softer note.
 * - Keeping seven with 0–1 or 6–7 lands.
 * - Stuck on lands, or flooded (context for the result, not a misplay).
 * The deck's role shapes the wording and what counts (docs/PLAY_RULES.md):
 * control holding up answers is its plan; aggro leaving early mana unspent
 * is a real cost; control needs every land drop.
 */
export function playFlags(r: GameReplay, cards: FlagCards, ctx: { role?: DeckRole; limited?: boolean } = {}): PlayFlag[] {
  const out: PlayFlag[] = []
  const role = ctx.role ?? 'midrange'
  if (r.mulligans === 0 && r.openingHand.length === 7 && (r.openingLands <= 1 || r.openingLands >= 6)) {
    const why = r.openingLands <= 1
      ? ctx.limited ? 'In Limited a one-land keep is almost never right.' : 'Hands like that lose more often than a mulligan to six.'
      : 'Too few spells to do anything with the mana; a mulligan to six usually plays better.'
    out.push({ kind: 'risky-keep', turn: r.turns[0]?.turn ?? 1, tone: 'check', text: `Kept seven with ${r.openingLands} ${r.openingLands === 1 ? 'land' : 'lands'}. ${why}` })
  }
  const mine = r.turns.filter((t) => t.mine)
  mine.forEach((t, i) => {
    const playedLand = t.events.some((e) => e.who === 'me' && e.kind === 'land')
    const landInHand = t.hand.some((id) => cards.isLand(id))
    // A concession or a lethal hit on this turn: what was left undone doesn't matter.
    const last = t === r.turns[r.turns.length - 1]
    if (!playedLand && !last && (t.offered ? t.offered.land : landInHand)) {
      const why = role === 'control' ? ' Control decks need every land drop: their best cards cost the most.' : ' A missed land drop costs mana every turn after.'
      out.push({ kind: 'missed-land', turn: t.turn, tone: 'check', text: (t.offered ? 'Arena offered a land to play and none was played this turn.' : 'A land stayed in your hand and none was played this turn.') + why })
    }
    const castable = [...new Set(t.offered?.castable ?? [])].filter((id) => !cards.isLand(id) && !cards.isInstant?.(id))
    if (castable.length && !last) {
      // Their next turn: did you spend the mana you held (an instant, a flash card)?
      const next = r.turns[r.turns.indexOf(t) + 1]
      const usedOnTheirs = next && !next.mine ? next.events.filter((e) => e.who === 'me' && e.kind === 'cast').map((e) => (e as { grpId?: number }).grpId) : []
      // Only instants you could afford when you passed (Arena offered them): holding one you couldn't cast isn't a plan.
      const affordable = new Set([...(t.offered?.instants ?? []), ...(t.offered?.castable ?? []).filter((id) => cards.isInstant?.(id))])
      const heldInstants = [...new Set(t.hand.filter((id) => affordable.has(id)))]
      const names = list(castable.map((id) => cards.name(id)))
      if (usedOnTheirs.length) {
        // Held on purpose and used: not worth a flag.
      } else if (heldInstants.length && role !== 'aggro') {
        // Holding up an answer is a control or midrange deck's plan, used or not.
      } else if (heldInstants.length) {
        out.push({ kind: 'held-up-mana', turn: t.turn, tone: 'note', cards: [...castable, ...heldInstants], text: `You held up mana with ${list(heldInstants.map((id) => cards.name(id)))} in hand instead of casting ${names}, and didn't need it on their turn. An aggressive deck usually wants the threat on the board.` })
      } else {
        const early = role === 'aggro' && i < 3 ? ' Aggro decks want every early point of mana spent on threats.' : ''
        out.push({ kind: 'castable-left', turn: t.turn, tone: 'check', cards: castable, text: `Ended the turn with ${names} castable and didn't use the mana on their turn either.${early}` })
      }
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
