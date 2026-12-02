import { useMemo, useSyncExternalStore } from 'react'
import { sanitize } from '../../../core/coachQuota'
import { indexLog, type LogIndex, type LogMatch } from '../../../core/ladders/ladderLog'
import type { LadderMatchNote } from '../../../core/ladders/matchNote'
import type { Ladder, LadderMatch } from '../../../core/models'
import { useServices } from '../../../core/services/appServices'
import { YOU_ID } from '../../../core/services/ladderService'
import '../member.css'

// What the player-side ladder parts share: names, times and your log
// (the shared pieces of UI are in memberParts.tsx).

// Text-direction overrides and isolates: a name must not reorder the words around it.
const BIDI = /[\u202A-\u202E\u2066-\u2069]/g

/** Free text (a player's, ladder's or deck's name) cleaned and capped before it shows. */
export const safe = (text: string, max = 40) => sanitize(text.replace(BIDI, ''), max).trim()

/** A score as shown: "2–1". */
export const dash = (score: string) => score.replace(/-/g, '–')

const WHEN = new Intl.DateTimeFormat(undefined, { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' })
/** A time as shown on ladder rows: "Nov 28, 3:00 PM" (your local time). */
export const when = (at: number | string) => WHEN.format(new Date(at))
const ZONE = new Intl.DateTimeFormat(undefined, { timeZoneName: 'short' })
/** The same with its time zone, for a time that matters across zones: "Nov 28, 3:00 PM MST". */
export const whenZone = (at: number | string) => {
  const zone = ZONE.formatToParts(new Date(at)).find((p) => p.type === 'timeZoneName')?.value
  return zone ? `${when(at)} ${zone}` : when(at)
}

/** A player's name on this ladder; someone no longer on it is "Former player" (as live). */
export function useNames(ladder: Ladder): (id: string) => string {
  return useMemo(() => {
    const names = new Map(ladder.players.map((p) => [p.id, safe(p.name)]))
    return (id: string) => names.get(id) ?? 'Former player'
  }, [ladder.players])
}

/** "Ana beat Ben 2–1". */
export const matchLine = (m: LadderMatch, nameOf: (id: string) => string) => {
  const loser = m.winnerId === m.reporterId ? m.opponentId : m.reporterId
  return `${nameOf(m.winnerId)} beat ${nameOf(loser)}${m.score ? ` ${dash(m.score)}` : ''}`
}

/** Your synced games, grouped into matches (re-reads after every Sync). */
export function useLog(): LogIndex {
  const { decks } = useServices()
  const games = useSyncExternalStore(decks.subscribe, decks.allMatches)
  return useMemo(() => indexLog(games), [games])
}

/** What `ladders.reportMatch` takes for a match from your log against `opponentId`. */
export const logReport = (m: LogMatch, opponentId: string) => ({
  opponentId,
  winnerId: m.won ? YOU_ID : opponentId,
  score: m.score,
  arenaMatchId: m.matchId,
  ...(m.playedAt !== null ? { playedAt: new Date(m.playedAt).toISOString() } : {}),
})

/** "Won 2–1 vs Rookwater" for a match from your log. */
export const logResultLine = (m: LogMatch, opponent: string) => `${m.won === null ? 'Unfinished' : m.won ? 'Won' : 'Lost'} ${m.wins}–${m.losses} vs ${opponent}`

export type NoteLook = 'counts' | 'waiting' | 'disputed' | 'out'
/** How a verdict looks: counted, waiting on a confirm, disputed, otherwise left out. */
export const noteLook = (n: LadderMatchNote, m?: LadderMatch): NoteLook => (n.counts ? 'counts' : n.waiting ? 'waiting' : m?.status === 'disputed' ? 'disputed' : 'out')
