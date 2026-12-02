/**
 * Whether a ladder match counts toward the standings, a short label for its
 * row, and the full reason (shown on hover and in the match popout). Copied
 * from the live app: mtgArenaCoach `features/ladders/ladder_match_note.dart`.
 * Pure.
 */
import type { LadderMatch, LadderSettings } from '../models'
import { resultBy } from './rules'

export interface LadderMatchNote {
  /** It moves the standings. */
  counts: boolean
  /** Not counted yet, but it will once someone acts (a confirm). */
  waiting: boolean
  /** For the row, e.g. "Disputed: not counted". */
  label: string
  /** Why it does (or doesn't) count, in full sentences. */
  why: string
}

const dash = (score: string) => score.replace(/-/g, '–')

/** Both players' entries of a disputed match, side by side. */
export function ladderEntriesLine(m: LadderMatch, nameOf: (id: string) => string): string {
  const says = (id: string) => {
    const r = resultBy(m, id)
    if (!r) return `${nameOf(id)}: disputed, no result entered yet`
    const loser = r.winnerId === m.reporterId ? m.opponentId : m.reporterId
    return `${nameOf(id)} says ${nameOf(r.winnerId)} beat ${nameOf(loser)} ${dash(r.score)}`
  }
  return `${says(m.reporterId)} · ${says(m.opponentId)}`
}

export interface NoteContext {
  /** From `overLimit(ladder, matches)`. */
  overLimit: boolean
  /** The ladder's players (active or waiting for approval). */
  members: ReadonlySet<string>
  /** The approved ones. */
  active: ReadonlySet<string>
  nameOf: (id: string) => string
}

/** Why match `m` on ladder `l` counts or not, checked in the same order the standings leave matches out. */
export function ladderMatchNote(l: LadderSettings, m: LadderMatch, { overLimit, members, active, nameOf }: NoteContext): LadderMatchNote {
  const reporter = nameOf(m.reporterId)
  const opponent = nameOf(m.opponentId)
  if (m.status === 'disputed') {
    const raised = m.escalatedBy ? ` ${nameOf(m.escalatedBy)} asked the mods to settle it.` : ''
    return {
      counts: false, waiting: false, label: 'Disputed: not counted',
      why: `The two players entered different results (${ladderEntriesLine(m, nameOf)}). It doesn’t count until they enter the same result, or a mod settles it.${raised}`,
    }
  }
  if (m.status === 'pending' && !m.arenaMatchId) {
    return {
      counts: false, waiting: true, label: `Waiting for ${opponent}: not counted yet`,
      why: `${reporter} entered this result by hand, so it counts once ${opponent} confirms it (or enters the same result), or a mod does.`,
    }
  }
  for (const id of [m.reporterId, m.opponentId]) {
    if (active.has(id)) continue
    const name = nameOf(id)
    return members.has(id)
      ? {
          counts: false, waiting: false, label: `Not counted: ${name} isn’t approved yet`,
          why: `${name} asked to join but hasn’t been approved, and only matches between approved players count. It counts as soon as they’re approved.`,
        }
      : {
          counts: false, waiting: false, label: `Not counted: ${name} left the ladder`,
          why: `${name} is no longer on this ladder (they left or were removed), so their matches don’t count toward the standings any more.`,
        }
  }
  if (overLimit) {
    const cap = l.maxPerOpponentWeek
    return {
      counts: false, waiting: false, label: 'Over the weekly limit: not counted',
      why: `This ladder counts at most ${cap} match${cap === 1 ? '' : 'es'} a week against the same opponent. ${reporter} and ${opponent} already had ${cap} counted in the 7 days before this one, so it’s listed but doesn’t count.`,
    }
  }
  if (m.status === 'confirmed' && m.editedBy) {
    return { counts: true, waiting: false, label: 'Corrected by a mod', why: `${nameOf(m.editedBy)} set this result (as a mod), so it counts as shown.` }
  }
  if (m.status === 'confirmed') {
    return { counts: true, waiting: false, label: 'Confirmed', why: 'Both players agree on this result, so it counts toward the standings.' }
  }
  return {
    counts: true, waiting: false, label: 'Counted from the Arena log',
    why: `Read from ${reporter}’s Arena log, so it counts right away. If ${opponent} enters a different result, it stops counting until they agree or a mod settles it.`,
  }
}

/** The heading over a match's reason (its popout). */
export const noteTitle = (n: LadderMatchNote) => (n.counts ? 'Counts toward the standings' : n.waiting ? 'Doesn’t count yet' : 'Doesn’t count')

/** The reason as one line, for a hover. */
export const noteHover = (n: LadderMatchNote) => `${n.counts ? 'Counts' : n.waiting ? 'Not counted yet' : 'Doesn’t count'}: ${n.why}`
