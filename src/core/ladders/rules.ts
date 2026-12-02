/**
 * Ladder rules, copied from the live app so the Lab scores and gates ladders
 * the same way: mtgArenaCoach `app/lib/core/services/ladder_service.dart`
 * (LS), `ladder_results.dart`, `firestore.rules` and
 * `functions/src/ladderResults.ts` (the server's copy and the Discord
 * messages). Pure: no React, no storage, no clock (callers pass `now` in ms).
 *
 * Standings are never stored: they are replayed from the counted matches,
 * oldest first, with exact numbers (round only for display).
 */
import type { LadderEntry, LadderMatch, LadderScoring, LadderSettings, RankTier } from '../models'

export type { LadderEntry, LadderMatch, LadderScoring, LadderSettings } from '../models'

const DAY_MS = 24 * 60 * 60 * 1000
const WEEK_MS = 7 * DAY_MS

/** Elo: everyone starts at 1500; K = 32. */
export const ELO_START = 1500
export const ELO_K = 32
/** Points: a win is worth 3, a loss 0. */
export const POINTS_PER_WIN = 3
/** Wager: everyone starts with 1,000 ladder points (never money); the winner takes 8% of the loser's. */
export const WAGER_START = 1000
export const WAGER_PCT = 8
/** Late entry: wins count this % less per day late, unless the creator picks another. */
export const DEFAULT_LATE_PCT = 5
/** The most ladders one person may run at once (not over; admins aside). */
export const MAX_RUNNING_LADDERS = 2
/** Most players a ladder can hold. */
export const MAX_PLAYERS_CAP = 256
/** How long "Ready to play" lasts once switched on. */
export const READY_FOR_MS = 60 * 60 * 1000
/** The formats a ladder can be played in (LS ladderFormats). */
export const LADDER_FORMATS = ['Standard', 'Pioneer', 'Historic', 'Timeless', 'Brawl', 'Competitive Brawl'] as const
/** Arena's rank tiers, lowest first (a ladder's minimum rank). */
export const RANK_TIERS: readonly RankTier[] = ['Bronze', 'Silver', 'Gold', 'Platinum', 'Diamond', 'Mythic']

const ms = (iso: string) => Date.parse(iso)

/** The late penalty % a ladder carries per day, clamped to 0-50 (LS fromMap). */
export const clampLatePct = (pct: number) => Math.min(50, Math.max(0, Math.round(pct)))

// ---------------------------------------------------------------------------
// The season (LS Ladder)

/** When play begins: the entry deadline when it is after the start, else the start. */
export function playStarts(l: LadderSettings): number {
  return l.joinBy && ms(l.joinBy) > ms(l.startsAt) ? ms(l.joinBy) : ms(l.startsAt)
}

/** Waits for the organizer's Start season (entries close at or after the season's end). */
export const manualStart = (l: LadderSettings) => !!l.joinBy && ms(l.joinBy) >= ms(l.endsAt)

/** Ended by the organizer, or past its end date. */
export const isOver = (l: LadderSettings, now: number) => l.status === 'ended' || now >= ms(l.endsAt)

/** Play has begun (entries closed, the roster started). */
export const started = (l: LadderSettings, now: number) => now >= playStarts(l)

/** Matches can be reported: active, in season, after play starts. */
export const takesMatches = (l: LadderSettings, now: number) => l.status === 'active' && !isOver(l, now) && started(l, now)

/** When entries close: an approve-entry ladder at its entry deadline; an open one never (until locked, full or over). */
export const entriesClose = (l: LadderSettings): number | null => (l.access === 'open' || !l.joinBy ? null : ms(l.joinBy))

/** New players may join (or ask to): not locked, not over, before entries close. */
export function takesEntries(l: LadderSettings, now: number): boolean {
  const close = entriesClose(l)
  return !l.locked && !isOver(l, now) && (close === null || now < close)
}

/** The format being played at `now`. */
export function formatAt(l: LadderSettings, now: number): string {
  let f = l.format
  for (const p of [...l.phases].sort((a, b) => ms(a.from) - ms(b.from))) if (now >= ms(p.from)) f = p.format
  return f
}

/** Every format the ladder uses, in order, no repeats. */
export const formatsOf = (l: LadderSettings) => [...new Set([l.format, ...l.phases.map((p) => p.format)])]

/** Whether a player at Arena rank `tier` (null: unknown) may join. */
export function rankAllows(l: LadderSettings, tier: RankTier | null | undefined): boolean {
  if (!l.minRank) return true
  const need = RANK_TIERS.indexOf(l.minRank)
  const have = tier ? RANK_TIERS.indexOf(tier) : -1
  return need < 0 || have >= need
}

/** The creator. */
export const runBy = (l: LadderSettings, id: string | null | undefined) => !!id && id === l.ownerId
/** The creator or one of the ladder's mods. */
export const modBy = (l: LadderSettings, id: string | null | undefined) => runBy(l, id) || (!!id && l.mods.includes(id))

/** Ladders `id` created that are still running (or yet to start) at `now`. */
export const runningLaddersOf = (ladders: readonly LadderSettings[], id: string, now: number) =>
  ladders.filter((l) => l.ownerId === id && !isOver(l, now)).length

// ---------------------------------------------------------------------------
// Late entry (LS 143-162)

/** Full days after the 24-hour grace from play start; 0 without an entry deadline. */
export function daysLateAt(l: LadderSettings, at: number): number {
  const start = playStarts(l)
  if (!l.joinBy || at <= start) return 0
  return Math.floor(Math.floor((at - start) / 60_000) / (24 * 60))
}

/** The penalty someone joining at `at` gets, as a total % (capped at 90). */
export function latePenaltyAt(l: LadderSettings, at: number): number {
  const pct = clampLatePct(l.latePenaltyPct)
  return pct <= 0 ? 0 : Math.min(90, daysLateAt(l, at) * pct)
}

// ---------------------------------------------------------------------------
// Matches

/** When a match was played: the time in the Arena log, else when it was reported. */
export const matchTime = (m: LadderMatch) => ms(m.playedAt ?? m.reportedAt)
export const loserOf = (m: LadderMatch) => (m.winnerId === m.reporterId ? m.opponentId : m.reporterId)
export const involves = (m: LadderMatch, id: string) => m.reporterId === id || m.opponentId === id
const between = (m: LadderMatch, a: string, b: string) => involves(m, a) && involves(m, b)

/** Counts toward the standings: confirmed, or from an Arena log and not disputed. */
export const counts = (m: LadderMatch) => m.status === 'confirmed' || (m.status === 'pending' && !!m.arenaMatchId)

/** The scores a result may have: Bo1 only 1-0, Bo3 2-0 or 2-1 (firestore.rules). */
export const validScores = (bestOf: 1 | 3): string[] => (bestOf === 3 ? ['2-0', '2-1'] : ['1-0'])
export const validScore = (bestOf: 1 | 3, score: string) => validScores(bestOf).includes(score)

/** Matches between `a` and `b` (not disputed) reported in the 7 days before `now`. */
export const matchesThisWeek = (matches: readonly LadderMatch[], a: string, b: string, now: number) =>
  matches.filter((m) => between(m, a, b) && m.status !== 'disputed' && now - ms(m.reportedAt) < WEEK_MS).length

/**
 * The matches a ladder's weekly limit leaves out (their ids): a pair's match
 * does not count when the limit's worth of their matches already count in
 * the 7 days before it (LS ladderOverLimit).
 */
export function overLimit(l: LadderSettings, matches: readonly LadderMatch[]): Set<string> {
  const cap = l.maxPerOpponentWeek
  const over = new Set<string>()
  if (cap <= 0) return over
  const seen = new Set<string>()
  const counted = new Map<string, number[]>()
  for (const m of [...matches].sort((a, b) => matchTime(a) - matchTime(b))) {
    if (!counts(m)) continue
    // The same Arena match reported by both players is one match.
    if (m.arenaMatchId) {
      if (seen.has(m.arenaMatchId)) continue
      seen.add(m.arenaMatchId)
    }
    const pair = [m.reporterId, m.opponentId].sort().join('|')
    const at = matchTime(m)
    const earlier = counted.get(pair) ?? []
    counted.set(pair, earlier)
    if (earlier.filter((t) => at - t < WEEK_MS).length >= cap) over.add(m.id)
    else earlier.push(at)
  }
  return over
}

/** How a match shows: its status, or over the weekly limit, or corrected by a mod. */
export type LadderMatchShown = LadderMatch['status'] | 'over-limit' | 'edited'
export function matchStatus(m: LadderMatch, over: ReadonlySet<string>): LadderMatchShown {
  if (counts(m) && over.has(m.id)) return 'over-limit'
  if (m.editedBy && m.status === 'confirmed') return 'edited'
  return m.status
}

/** The result `id` says happened: the reporter's, or the opponent's claim (null until they enter one). */
export function resultBy(m: LadderMatch, id: string): { winnerId: string; score: string } | null {
  if (id === m.reporterId) return { winnerId: m.winnerId, score: m.score }
  if (id === m.opponentId && m.claimWinnerId && m.claimScore) return { winnerId: m.claimWinnerId, score: m.claimScore }
  return null
}

/**
 * A player's own entry of the result (LS 593-624): when both entries agree
 * the match counts (confirmed); otherwise it is disputed until they do or a
 * mod settles it.
 */
export function entered(m: LadderMatch, by: string, winnerId: string, score: string): LadderMatch {
  const mine = by === m.reporterId
  const other = mine
    ? m.claimWinnerId ? { winnerId: m.claimWinnerId, score: m.claimScore ?? '' } : null
    : { winnerId: m.winnerId, score: m.score }
  const agree = !!other && other.winnerId === winnerId && other.score === score
  return {
    ...m,
    winnerId: mine ? winnerId : m.winnerId,
    score: mine ? score : m.score,
    status: agree ? 'confirmed' : 'disputed',
    claimWinnerId: mine ? m.claimWinnerId : winnerId,
    claimScore: mine ? m.claimScore : score,
  }
}

// ---------------------------------------------------------------------------
// Standings (LS 735-843)

export interface LadderStanding {
  player: LadderEntry
  /** Elo rating, or points: exact (round only to show it). */
  rating: number
  wins: number
  losses: number
  /** Joined after play started: wins count this % less (Wager: a smaller starting stack). */
  latePct: number
  daysLate: number
  /** Longest run of wins. */
  bestStreak: number
}

export interface LadderHighlight {
  winner: string
  loser: string
  score: string
  /** The winner's rating gap before the match (positive: the underdog won). */
  gap: number
}

/** Where a new (or match-less) player starts: Elo 1500, Wager 1000 less the late %, Points 0. */
export const startRating = (scoring: LadderScoring, latePct = 0) =>
  scoring === 'elo' ? ELO_START : scoring === 'wager' ? (WAGER_START * (100 - latePct)) / 100 : 0

/**
 * The matches that count, oldest reported first: confirmed or pending from
 * a log, between active players, within the weekly limit, each Arena match once.
 */
export function countedMatches(l: LadderSettings, players: readonly LadderEntry[], matches: readonly LadderMatch[]): LadderMatch[] {
  const active = new Set(players.filter((p) => p.status === 'active').map((p) => p.id))
  const over = overLimit(l, matches)
  const seen = new Set<string>()
  return [...matches]
    .sort((a, b) => ms(a.reportedAt) - ms(b.reportedAt))
    .filter((m) => counts(m) && !over.has(m.id) && active.has(m.winnerId) && active.has(loserOf(m)))
    .filter((m) => {
      if (!m.arenaMatchId) return true
      if (seen.has(m.arenaMatchId)) return false
      seen.add(m.arenaMatchId)
      return true
    })
}

export interface LadderOutcome {
  standings: LadderStanding[]
  /** Matches that counted. */
  played: number
  /** The biggest upset (Elo and Wager: the lower-rated player won), if any. */
  upset: LadderHighlight | null
}

/** Standings plus what made the season (functions ladderOutcome). */
export function ladderOutcome(l: LadderSettings, players: readonly LadderEntry[], matches: readonly LadderMatch[]): LadderOutcome {
  const elo = l.scoring === 'elo'
  const wager = l.scoring === 'wager'
  const rows = new Map<string, LadderStanding & { streak: number }>()
  for (const p of players) {
    if (p.status !== 'active') continue
    const joined = ms(p.joinedAt)
    const late = latePenaltyAt(l, joined)
    rows.set(p.id, { player: p, rating: startRating(l.scoring, late), wins: 0, losses: 0, latePct: late, daysLate: daysLateAt(l, joined), bestStreak: 0, streak: 0 })
  }
  const done = countedMatches(l, players, matches)
  let upset: LadderHighlight | null = null
  for (const m of done) {
    const w = rows.get(m.winnerId)!
    const lo = rows.get(loserOf(m))!
    const gap = lo.rating - w.rating
    if ((elo || wager) && gap > 0 && (!upset || gap > upset.gap)) upset = { winner: w.player.name, loser: lo.player.name, score: m.score, gap: Math.round(gap) }
    w.wins++
    lo.losses++
    w.streak++
    w.bestStreak = Math.max(w.bestStreak, w.streak)
    lo.streak = 0
    if (wager) {
      // The winner takes 8% of the loser's points as they stand; a late
      // entrant's penalty is already in their smaller starting stack.
      const stake = (lo.rating * WAGER_PCT) / 100
      w.rating += stake
      lo.rating -= stake
    } else if (elo) {
      const expected = 1 / (1 + 10 ** ((lo.rating - w.rating) / 400))
      const delta = ELO_K * (1 - expected)
      // A late entrant's wins gain less; what the loser drops is unchanged.
      w.rating += (delta * (100 - w.latePct)) / 100
      lo.rating -= delta
    } else {
      w.rating += (POINTS_PER_WIN * (100 - w.latePct)) / 100
    }
  }
  const standings = [...rows.values()].map(({ streak: _s, ...r }) => r).sort(byStanding)
  return { standings, played: done.length, upset }
}

/** Standings order: best rating first; ties: more wins, then fewer games. */
export const byStanding = (a: { rating: number; wins: number; losses: number }, b: { rating: number; wins: number; losses: number }) =>
  b.rating - a.rating || b.wins - a.wins || a.wins + a.losses - (b.wins + b.losses)

/** Standings from the counted matches between active players: best first (ties: more wins, then fewer games). */
export const ladderStandings = (l: LadderSettings, players: readonly LadderEntry[], matches: readonly LadderMatch[]) =>
  ladderOutcome(l, players, matches).standings

/** A rating as shown: Elo rounded, Wager rounded with pts, Points whole or to one decimal (functions showRating). */
export function showRating(scoring: LadderScoring, r: number): string {
  if (scoring === 'elo') return `${Math.round(r)}`
  if (scoring === 'wager') return `${Math.round(r)} pts`
  const p = Math.round(r * 10) / 10
  return `${Number.isInteger(p) ? p : p.toFixed(1)} pts`
}

const SCORING_LABEL: Record<LadderScoring, string> = { elo: 'Elo', points: 'Points', wager: 'Wager' }
export const scoringLabel = (s: LadderScoring) => SCORING_LABEL[s]

// ---------------------------------------------------------------------------
// Places (ladder_results.dart)

export interface LadderPlace {
  id: string
  name: string
  /** 1 for first; tied players share a place. */
  place: number
  wins: number
  losses: number
  rating: number
}

export interface LadderResult {
  ladderId: string
  name: string
  scoring: LadderScoring
  /** The season is over: these are its final standings. */
  over: boolean
  places: LadderPlace[]
  /** Matches that counted. */
  matches: number
  /** First place (several on a tie); empty when no game counted. */
  winners: LadderPlace[]
  /** "Ana · 7–2 · 1612 Elo", "Ana and Ben tied · 9 pts", or "No winner (no games played)". */
  winnerLine: string
}

const ratingLabel = (s: LadderScoring, r: number) => (s === 'elo' ? `${Math.round(r)} Elo` : showRating(s, r))

/** Places from the standings: the same (shown) rating, wins and games share a place. */
export function ladderResult(l: LadderSettings, players: readonly LadderEntry[], matches: readonly LadderMatch[], now: number): LadderResult {
  const rows = ladderStandings(l, players, matches)
  const key = (s: LadderStanding) => `${Math.round(s.rating)}|${s.wins}|${s.wins + s.losses}`
  const places: LadderPlace[] = []
  rows.forEach((s, i) => {
    const place = i > 0 && key(rows[i - 1]) === key(s) ? places[i - 1].place : i + 1
    places.push({ id: s.player.id, name: s.player.name, place, wins: s.wins, losses: s.losses, rating: s.rating })
  })
  const played = places.reduce((n, p) => n + p.wins, 0)
  const winners = played === 0 ? [] : places.filter((p) => p.place === 1)
  let winnerLine = 'No winner (no games played)'
  if (winners.length) {
    const names = winners.length === 1
      ? winners[0].name
      : `${winners.slice(0, -1).map((p) => p.name).join(', ')} and ${winners[winners.length - 1].name} tied`
    winnerLine = `${names} · ${winners[0].wins}–${winners[0].losses} · ${ratingLabel(l.scoring, winners[0].rating)}`
  }
  return { ladderId: l.id, name: l.name, scoring: l.scoring, over: isOver(l, now), places, matches: played, winners, winnerLine }
}

// ---------------------------------------------------------------------------
// Discord messages (functions/src/ladderResults.ts). Pure builders: the Lab
// has no backend to post them, but keeps them for parity and the later server.

type Raw = Record<string, unknown>
const SCORING_TEXT: Record<LadderScoring, string> = { elo: 'Elo', points: 'Points', wager: 'Wager (ladder points only)' }
const ACCESS_TEXT = { open: 'Open: anyone can join', approve: 'Invite only: the organizer approves each player' } as const
const discordTime = (at: number, style = 'f') => `<t:${Math.floor(at / 1000)}:${style}>`

/** A plain recap from the facts, when no model writes one. */
export function fallbackRecap(l: LadderSettings, o: LadderOutcome): string {
  const top = o.standings.filter((r) => r.wins + r.losses > 0)
  const fmt = formatsOf(l).join(', then ')
  if (top.length === 0) {
    return `${l.name} has wrapped up its ${fmt} season. No matches counted toward the standings this time, ` +
      'so there is no champion to crown, but the ladder is ready for a rematch whenever its players are.'
  }
  const [first, second, third] = top
  const s = (n: number) => (n === 1 ? '' : 'es')
  const show = (r: LadderStanding) => showRating(l.scoring, r.rating)
  const p1 = [
    `${l.name} has finished its ${fmt} season (best of ${l.bestOf}, ${SCORING_TEXT[l.scoring]} scoring), ` +
      `and ${first.player.name} takes the top spot at ${show(first)} with a ${first.wins}-${first.losses} record.`,
    second
      ? `${second.player.name} finished second at ${show(second)} (${second.wins}-${second.losses})` +
        (third ? `, with ${third.player.name} third at ${show(third)} (${third.wins}-${third.losses}).` : '.')
      : '',
    `${o.played} match${s(o.played)} counted across ${o.standings.length} player${o.standings.length === 1 ? '' : 's'}.`,
    first.bestStreak >= 3 ? `${first.player.name}'s best run was ${first.bestStreak} wins in a row.` : '',
    o.upset ? `The biggest upset of the season: ${o.upset.winner} over ${o.upset.loser}${o.upset.score ? ` (${o.upset.score})` : ''}.` : '',
  ].filter(Boolean).join(' ')
  const p2 = `Thanks to everyone who played. Congratulations to ${first.player.name}, and good luck to the whole field next season.`
  return `${p1}\n\n${p2}`
}

/** The season-over message: the recap, then the standings and the season's details. `link`: the ladder's page. */
export function discordMessage(l: LadderSettings, o: LadderOutcome, recap: string, link: string): Raw {
  const played = o.standings.filter((r) => r.wins + r.losses > 0)
  const top = played.slice(0, 10)
  const lines = top.map((r, i) => `**${i + 1}.** ${r.player.name}: ${showRating(l.scoring, r.rating)} (${r.wins}-${r.losses})`)
  if (played.length > top.length) lines.push(`…and ${played.length - top.length} more`)
  const champ = top[0]
  return {
    content: champ ? `**${l.name}** is over. Congratulations to **${champ.player.name}**!` : `**${l.name}** is over.`,
    allowed_mentions: { parse: [] },
    embeds: [
      {
        title: `${l.name}: final results`.slice(0, 256),
        url: link,
        description: recap.slice(0, 4000),
        color: 0xc9a227,
        fields: [
          ...(lines.length ? [{ name: 'Final standings', value: lines.join('\n').slice(0, 1024) }] : []),
          { name: 'Format', value: `${formatsOf(l).join(' → ')} · Best of ${l.bestOf}`, inline: true },
          { name: 'Scoring', value: SCORING_TEXT[l.scoring], inline: true },
          { name: 'Matches', value: `${o.played}`, inline: true },
        ],
        footer: { text: `Arena Coach ladders · arenacoach.io${l.ownerName ? ` · Run by ${l.ownerName}` : ''}`.slice(0, 2048) },
      },
    ],
  }
}

/** Where a ladder's post stands: taking players, entry closed, or the season is over. */
export type LadderPostState = 'open' | 'entry-closed' | 'closed'

export function ladderPostState(l: LadderSettings, now: number): LadderPostState {
  if (isOver(l, now)) return 'closed'
  if (l.locked) return 'entry-closed'
  if (l.access === 'approve' && l.joinBy && now >= ms(l.joinBy)) return 'entry-closed'
  return 'open'
}

/** The ladders-channel message for a ladder, as it stands (`state`). `link`: the ladder's page. */
export function newLadderMessage(l: LadderSettings, link: string, state: LadderPostState = 'open'): Raw {
  const closed = state === 'closed'
  const entryClosed = state === 'entry-closed'
  const manual = manualStart(l)
  const joinBy = l.joinBy ? ms(l.joinBy) : null
  const late = clampLatePct(l.latePenaltyPct)
  const rules: string[] = []
  if (l.minRank) rules.push(`${l.minRank} rank or higher to join`)
  if (l.maxPerOpponentWeek > 0) rules.push(`At most ${l.maxPerOpponentWeek} match${l.maxPerOpponentWeek === 1 ? '' : 'es'} against the same opponent a week`)
  if (l.requireLog) rules.push('Matches must come from your synced Arena log')
  if (joinBy !== null && !manual && late > 0) rules.push(`Joining late: ${late}% less per day late after a 24-hour grace period`)
  const when = manual
    ? `Starts when the organizer opens play · ends ${discordTime(ms(l.endsAt), 'D')}`
    : `${discordTime(ms(l.startsAt), 'D')} to ${discordTime(ms(l.endsAt), 'D')}`
  const entry = closed
    ? 'Closed: this ladder\'s season is over'
    : entryClosed
    ? 'Entry closed: this ladder isn\'t taking new players'
    : ACCESS_TEXT[l.access] + (joinBy !== null && !manual && l.access === 'approve' ? ` · entries close ${discordTime(joinBy)}` : '')
  const fields = [
    { name: 'Format', value: `${formatsOf(l).join(' → ')} · Best of ${l.bestOf}`, inline: true },
    { name: 'Scoring', value: SCORING_TEXT[l.scoring], inline: true },
    { name: 'Players', value: l.maxPlayers > 0 ? `Up to ${l.maxPlayers}` : 'Open', inline: true },
    { name: 'Season', value: when },
    { name: 'Entry', value: entry },
    ...(rules.length ? [{ name: 'Rules', value: rules.join('\n').slice(0, 1024) }] : []),
  ]
  const by = l.ownerName ? ` by ${l.ownerName}` : ''
  return {
    content: closed
      ? `Closed: **${l.name}**${by}. This ladder's season is over. See the standings: ${link}`
      : entryClosed
      ? `Entry closed: **${l.name}**${by}. The season is under way; follow the standings: ${link}`
      : `New ladder: **${l.name}**${by}. Join here: ${link}`,
    allowed_mentions: { parse: [] },
    embeds: [
      {
        title: `${closed ? 'Closed: ' : entryClosed ? 'Entry closed: ' : ''}${l.name}`.slice(0, 256),
        url: link,
        description: (l.description || 'A new ladder is open on Arena Coach.').replace(/@(everyone|here)/gi, '$1').slice(0, 1000),
        color: closed ? 0x6b7280 : entryClosed ? 0xc9a227 : 0x2f64e0,
        fields,
        footer: { text: 'Arena Coach ladders · arenacoach.io' },
      },
    ],
  }
}
