import type { GameReplay, ReplayTurn } from '../log/gameLog'
import type { DeckRole } from './deckRole'

export type FlagKind = 'missed-land' | 'castable-left' | 'held-up-mana' | 'flash-held' | 'no-attack' | 'chump-block' | 'risky-keep' | 'stuck-on-lands' | 'flooded'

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
  /** A card with flash (not an instant): a permanent you can bring in on their turn. */
  hasFlash?(grpId: number): boolean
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
    if (!last) {
      const h = heldPlay(r, t, cards, role, i)
      if (h) out.push(h)
      const a = attackCheck(t, mine[i - 1], out, cards)
      if (a) out.push(a)
    }
    const lands = landsOf(t)
    if (i === 3 && lands < 3 && !landInHand) out.push({ kind: 'stuck-on-lands', turn: t.turn, tone: 'note', text: `Stuck on ${lands} ${lands === 1 ? 'land' : 'lands'} on your fourth turn with none in hand.` })
    if (i >= 5 && lands >= 7 && t.hand.length > 0 && t.hand.every((id) => cards.isLand(id)) && !out.some((f) => f.kind === 'flooded')) {
      out.push({ kind: 'flooded', turn: t.turn, tone: 'note', text: `Flooded: ${lands} lands in play and only lands in hand.` })
    }
  })
  for (const t of r.turns) {
    const c = !t.mine ? chumpCheck(t, cards) : null
    if (c) out.push(c)
  }
  return out.sort((a, b) => a.turn - b.turn)
}

const creaturesOf = (t: ReplayTurn, side: 0 | 1) => t.battlefield[side].filter((c) => c.creature).length
const nonlandOf = (t: ReplayTurn, side: 0 | 1) => t.battlefield[side].filter((c) => !c.land).length
const attackedOn = (t?: ReplayTurn) => !!t?.combat?.attackers.some((a) => a.side === 'me')

/**
 * Your attacks (Attacking and Blocking; Playing From Ahead): creatures Arena
 * offered as attackers that stayed home while they had no creatures to block
 * (free damage); or holding back two turns running while well ahead on board.
 */
function attackCheck(t: ReplayTurn, prev: ReplayTurn | undefined, out: PlayFlag[], cards: FlagCards): PlayFlag | null {
  const could = t.combat?.couldAttack ?? []
  if (!could.length || attackedOn(t)) return null
  if (creaturesOf(t, 1) === 0) {
    return { kind: 'no-attack', turn: t.turn, tone: 'check', cards: could, text: `${list(could.map((id) => cards.name(id)))} could have attacked, and they had no creatures to block.` }
  }
  const ahead = nonlandOf(t, 0) >= nonlandOf(t, 1) + 2
  if (ahead && prev && (prev.combat?.couldAttack ?? []).length && !attackedOn(prev) && !out.some((f) => f.kind === 'no-attack' && f.turn === prev.turn)) {
    return { kind: 'no-attack', turn: t.turn, tone: 'note', cards: could, text: 'You held back your attackers two turns running while well ahead on board. Pressing a lead keeps them from recovering.' }
  }
  return null
}

/**
 * A chump block at a healthy life total (Damage Racing): your blocker died,
 * nothing it blocked did, and you were still at 12 or more. Early chumps spend
 * a creature you'll want later.
 */
function chumpCheck(t: ReplayTurn, cards: FlagCards): PlayFlag | null {
  const died = (who: 'me' | 'opp', grpId: number) => t.events.some((e) => e.kind === 'removed' && e.who === who && e.grpId === grpId)
  for (const b of t.combat?.blocks ?? []) {
    if (b.side !== 'me' || !died('me', b.grpId) || b.blocking.some((a) => died('opp', a))) continue
    if (t.life[0] >= 12) return { kind: 'chump-block', turn: t.turn, tone: 'note', cards: [b.grpId], text: `Chump-blocked with ${cards.name(b.grpId)} at ${t.life[0]} life. Early chump blocks spend a creature you'll want later; save them for when the damage matters.` }
  }
  return null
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

/**
 * A play you could have made and didn't, judged by asking why you might have
 * held it rather than by a rule per card (docs/PLAY_RULES.md, "Why you held it"):
 * - Did you use the mana on their turn? Then the hold was the plan: nothing.
 * - A flash card held through their attack: flash is at its best then (a
 *   surprise blocker, The Wandering Emperor exiling an attacker), so that's
 *   worth a look.
 * - Otherwise, the reasons that fit what you saw: an answer you could afford
 *   held up, being well ahead on board (holding back plays around a sweeper).
 *   With a reason, a softer note that names it (none for control holding up
 *   answers, its plan); with none, a check.
 */
function heldPlay(r: GameReplay, t: ReplayTurn, cards: FlagCards, role: DeckRole, i: number): PlayFlag | null {
  const offered = [...new Set([...(t.offered?.castable ?? []), ...(t.offered?.instants ?? [])])].filter((id) => !cards.isLand(id))
  if (!offered.length) return null
  const next = r.turns[r.turns.indexOf(t) + 1]
  const theirs = next && !next.mine ? next : undefined
  const usedOnTheirs = theirs?.events.some((e) => e.who === 'me' && e.kind === 'cast')
  if (usedOnTheirs) return null
  // Their attack: from combat when the log has it, else damage you took on their turn.
  const attackedYou = !!theirs?.combat?.attackers.some((a) => a.side === 'opp') || !!theirs?.events.some((e) => e.who === 'me' && e.kind === 'damage')
  const instantTiming = (id: number) => !!cards.isInstant?.(id) || (t.offered?.instants ?? []).includes(id)
  const flashHeld = offered.filter((id) => cards.hasFlash?.(id) && t.hand.includes(id))
  if (flashHeld.length && attackedYou) {
    return { kind: 'flash-held', turn: t.turn, tone: 'check', cards: flashHeld, text: `They attacked you and ${list(flashHeld.map((id) => cards.name(id)))} stayed in hand. Flash is at its best during their combat: a surprise blocker, or an answer to an attacker.` }
  }
  const sorcerySpeed = offered.filter((id) => !instantTiming(id))
  if (!sorcerySpeed.length) return null
  const names = list(sorcerySpeed.map((id) => cards.name(id)))
  // Why might you have held it? Only reasons the turn shows.
  const answers = [...new Set(t.hand.filter((id) => instantTiming(id) && offered.includes(id)))]
  const nonland = (side: 0 | 1) => t.battlefield[side].filter((c) => !c.land).length
  const ahead = nonland(0) >= nonland(1) + 2
  const reasons: string[] = []
  if (answers.length) reasons.push(`you held up ${list(answers.map((id) => cards.name(id)))}`)
  if (ahead) reasons.push('you were well ahead on board, and holding back plays around a sweeper')
  if (answers.length && role !== 'aggro') return null // holding up answers is control's and midrange's plan
  if (reasons.length) {
    const kind: FlagKind = answers.length ? 'held-up-mana' : 'castable-left'
    return { kind, turn: t.turn, tone: 'note', cards: [...sorcerySpeed, ...answers], text: `You didn't cast ${names}. Why you might have held it: ${reasons.join('; ')}. The mana went unused on their turn${role === 'aggro' ? ', and an aggressive deck usually wants the threat on the board' : ''}.` }
  }
  const early = role === 'aggro' && i < 3 ? ' Aggro decks want every early point of mana spent on threats.' : ''
  return { kind: 'castable-left', turn: t.turn, tone: 'check', cards: sorcerySpeed, text: `Ended the turn with ${names} castable and didn't use the mana on their turn either.${early}` }
}
