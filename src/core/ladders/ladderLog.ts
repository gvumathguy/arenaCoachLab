/**
 * Ladder matches found in your own Arena log, copied from the live app
 * (mtgArenaCoach `features/ladders/ladder_log.dart`, `logMatchProblem` in
 * `ladders_page.dart` and `logMatchNote` in `ladder_match_note.dart`): which
 * synced games are a ladder match, their result, and why one can't be added.
 * Pure: no React, no storage, no clock (callers pass `now` in ms).
 */
import type { Format, LadderEntry, LadderMatch, LadderSettings, MatchResult } from '../models'
import { formatAt, playStarts, takesMatches, validScores } from './rules'
import type { LadderMatchNote } from './matchNote'

/** One match from your synced Arena log: who it was against, the result and the games. */
export interface LogMatch {
  /** Arena's match id. */
  matchId: string
  /** The opponent's in-game name as the log has it (tag dropped). */
  opponent: string
  /** The same name with its "#12345" tag, when the log carries one. */
  opponentFull: string
  /** Its games, in order. */
  games: MatchResult[]
  /** When its last game was played (ms); null when the log has no time. */
  playedAt: number | null
  wins: number
  losses: number
  /** The match result from your side; null when it isn't finished (or was a draw). */
  won: boolean | null
  bestOf3: boolean
  /** "2-1" from the winner's side; "1-0" for one game. */
  score: string
  /** A Direct Challenge (Arena's DirectGame events). */
  direct: boolean
  /** The format it was played in, as the Lab reads it; null when unknown. */
  format: Format | null
  /** The format's name for the player ("Timeless" where the event says so). */
  formatLabel: string
  deckId: string
}

/** An in-game name without its "#12345" tag, lowercased, for matching. */
export const arenaKey = (name: string) => name.split('#')[0].trim().toLowerCase()

/** A Direct Challenge game (Arena's DirectGame events). */
export const isDirectGame = (g: MatchResult) => (g.eventId ?? '').toLowerCase().startsWith('directgame')

// The Lab keeps five formats: Timeless and Alchemy read as Historic, Explorer
// as Pioneer, every Brawl as Brawl. An event's name says which where it can.
const FAMILY: Record<string, Format> = {
  Standard: 'Standard', Pioneer: 'Pioneer', Explorer: 'Pioneer', Historic: 'Historic', Timeless: 'Historic', Alchemy: 'Historic',
  Brawl: 'Brawl', 'Competitive Brawl': 'Brawl', Limited: 'Limited',
}
const EXACT = ['Competitive Brawl', 'Timeless', 'Alchemy'] as const
const exactFormat = (g: MatchResult) => EXACT.find((f) => (g.eventName ?? '').includes(f)) ?? null

/**
 * Whether a match counts for a ladder format `wanted` (LS ladderFormats):
 * Explorer is Pioneer, and where the event names its exact format (Timeless,
 * Alchemy, Competitive Brawl) only that ladder format takes it. A Direct
 * Challenge's log only carries the deck's format, so Historic and Timeless
 * (and the two Brawls) both take one.
 */
export function ladderFormatTakes(wanted: string, m: Pick<LogMatch, 'format' | 'games'>): boolean {
  const family = FAMILY[wanted]
  if (!family || m.format !== family) return false
  const first = m.games[0]
  const exact = first ? exactFormat(first) : null
  if (exact) return exact === wanted
  // Named plainly by a queue: it is that format, not its relatives.
  if (first && !isDirectGame(first)) return wanted === family || wanted === 'Explorer'
  return true
}

function toLogMatch(matchId: string, unsorted: MatchResult[]): LogMatch | null {
  const games = [...unsorted].sort((a, b) => (a.gameNo ?? 0) - (b.gameNo ?? 0) || Date.parse(a.playedAt) - Date.parse(b.playedAt))
  const first = games[0]
  const opponentFull = (first.opponentName ?? '').trim()
  const opponent = opponentFull.split('#')[0].trim()
  if (!opponent) return null
  const wins = games.filter((g) => g.won && !g.draw).length
  const losses = games.filter((g) => !g.won && !g.draw).length
  const bestOf3 = games.some((g) => g.bo === 'Bo3') || games.length > 1
  const need = bestOf3 ? 2 : 1
  // Only a finished match has a result: Arena's own match result (a conceded
  // match can end with the games tied), or enough game wins.
  const outcome = [...games].reverse().find((g) => g.matchOutcome)?.matchOutcome
  const won = outcome === 'win' ? true : outcome === 'loss' ? false : outcome === 'draw' ? null : wins >= need ? true : losses >= need ? false : null
  let score: string
  if (won === null) score = `${Math.max(wins, losses)}-${Math.min(wins, losses)}`
  else {
    // A match won by a concession counts the winner's missing games (2-1 after a 1-1 concession).
    const winner = won ? wins : losses
    const loser = won ? losses : wins
    const top = Math.max(winner, need)
    score = `${top}-${loser >= top ? top - 1 : loser}`
  }
  const times = games.map((g) => Date.parse(g.playedAt)).filter(Number.isFinite)
  const format = first.format ?? null
  return {
    matchId, opponent, opponentFull, games, playedAt: times.length ? Math.max(...times) : null, wins, losses, won, bestOf3, score,
    direct: isDirectGame(first), format, formatLabel: exactFormat(first) ?? format ?? 'another format', deckId: first.deckId,
  }
}

/** Your log, grouped into matches: by Arena match id, and by opponent. */
export interface LogIndex {
  byId: ReadonlyMap<string, LogMatch>
  /** Every match against that in-game name (tag and case ignored), newest first. */
  against(arenaName: string): LogMatch[]
}

export function indexLog(games: readonly MatchResult[]): LogIndex {
  const groups = new Map<string, MatchResult[]>()
  for (const g of games) {
    const id = g.matchId ?? g.id
    if (!id) continue
    const list = groups.get(id)
    if (list) list.push(g)
    else groups.set(id, [g])
  }
  const byId = new Map<string, LogMatch>()
  const byName = new Map<string, LogMatch[]>()
  for (const [id, gs] of groups) {
    const m = toLogMatch(id, gs)
    if (!m) continue
    byId.set(id, m)
    const key = arenaKey(m.opponent)
    const list = byName.get(key)
    if (list) list.push(m)
    else byName.set(key, [m])
  }
  for (const list of byName.values()) list.sort((a, b) => (b.playedAt ?? 0) - (a.playedAt ?? 0))
  return { byId, against: (name) => byName.get(arenaKey(name)) ?? [] }
}

export interface LogQuery {
  /** Only matches against this in-game name. */
  opponentArenaName?: string
  /** Only matches played at or after this time (ms). */
  since?: number
  /** Only Direct Challenges (ladder games are played as one); default true. */
  directOnly?: boolean
}

/** A list of log matches narrowed as the live app's `logMatches` narrows them. */
export function narrow(matches: readonly LogMatch[], { since, directOnly = true }: Omit<LogQuery, 'opponentArenaName'> = {}): LogMatch[] {
  return matches.filter((m) => !(since !== undefined && m.playedAt !== null && m.playedAt < since) && (!directOnly || m.direct))
}

/** Your synced matches since `since`, newest first; only those against `opponentArenaName` when given. */
export function logMatches(games: readonly MatchResult[], q: LogQuery = {}): LogMatch[] {
  const idx = indexLog(games)
  const want = q.opponentArenaName?.trim()
  const all = want ? idx.against(want) : [...idx.byId.values()].sort((a, b) => (b.playedAt ?? 0) - (a.playedAt ?? 0))
  return narrow(all, q)
}

const dash = (score: string) => score.replace(/-/g, '–')

/** Why log match `m` can't count for `l` (format, best of, unfinished), in a few words; null when it can. */
export function logMatchProblem(l: LadderSettings, m: LogMatch, now: number): string | null {
  if (m.won === null) return 'unfinished'
  if (!validScores(l.bestOf).includes(m.score)) return `not a best-of-${l.bestOf} result`
  const wanted = formatAt(l, m.playedAt ?? now)
  if (!ladderFormatTakes(wanted, m)) return `played in ${m.formatLabel}; the ladder plays ${wanted} then`
  if (m.playedAt !== null && m.playedAt < Date.parse(l.startsAt)) return 'played before the ladder was made'
  return null
}

/**
 * Why a match in your Arena log against a ladder player wasn't added to
 * ladder `l`; null when it can be (it's added on its own).
 */
export function logMatchNote(l: LadderSettings, m: LogMatch, now: number, opponent: string): LadderMatchNote | null {
  const no = (label: string, why: string): LadderMatchNote => ({ counts: false, waiting: false, label, why })
  if (m.won === null) {
    return no('Not finished: not added',
      'Your Arena log doesn’t show this match finishing (it may still be going, or a game was left before the end), so there’s no result to add. If it finishes, it’s added on your next sync.')
  }
  if (!m.direct) {
    return no('Not a Direct Challenge: not added',
      `Ladder matches are played as a Direct Challenge between the two players. This one came from a regular queue, so it doesn’t count even though you were paired with ${opponent}.`)
  }
  if (!validScores(l.bestOf).includes(m.score)) {
    return no(`Not best of ${l.bestOf}: not added`,
      `This ladder plays best of ${l.bestOf}, and this match ended ${dash(m.score)}, which isn’t a best-of-${l.bestOf} result.`)
  }
  const wanted = formatAt(l, m.playedAt ?? now)
  if (!ladderFormatTakes(wanted, m)) {
    return no('Wrong format: not added',
      `It was played in ${m.formatLabel}, but the ladder was playing ${wanted} at that time. Only games in the ladder’s format count.`)
  }
  const at = m.playedAt
  if (at !== null && at < Date.parse(l.startsAt)) return no('Before the ladder: not added', 'It was played before this ladder was made.')
  if (at !== null && at < playStarts(l)) {
    return no('Before the season: not added', 'It was played before the season started. Only matches played during the season count.')
  }
  if (at !== null && at >= Date.parse(l.endsAt)) return no('After the season: not added', 'It was played after the season ended.')
  return null
}

/** A log match against a ladder player that can be added. */
export interface FoundMatch {
  match: LogMatch
  /** Who it was against (the first candidate when the log can't say which). */
  opponent: LadderEntry
  /**
   * Set when several active players go by the log's Arena name (the tag
   * dropped: Ben#111 and Ben#222) and the log doesn't say which: the player
   * picks, and it is never added by itself.
   */
  candidates?: LadderEntry[]
}
/** A log match against a ladder player that wasn't added, and why. */
export interface NotAddedMatch extends FoundMatch {
  note: LadderMatchNote
}

/** Log match `m` can be added to `l` now: a finished Direct Challenge that fits, while the ladder takes results. */
export const fitsLadder = (l: LadderSettings, m: LogMatch, now: number) => takesMatches(l, now) && m.direct && logMatchProblem(l, m, now) === null

const fullKey = (name: string) => name.trim().toLowerCase()

/**
 * Your log against one ladder (the live ladder page): Direct Challenges
 * against its active players that aren't on it yet and can be added (`found`,
 * only while the ladder takes results), and the matches that can't, with why
 * (`notAdded`). Both empty unless `me` is an active player. Each log match
 * appears once: players are matched on the full name with its tag where the
 * log has one, else on the name alone, and a match two players could own
 * carries them as `candidates`.
 */
export function logAgainstLadder(
  l: LadderSettings & { players: readonly LadderEntry[]; matches: readonly LadderMatch[] },
  log: LogIndex,
  now: number,
  me: string,
  nameOf: (id: string) => string,
): { found: FoundMatch[]; notAdded: NotAddedMatch[] } {
  const found: FoundMatch[] = []
  const notAdded: NotAddedMatch[] = []
  if (!l.players.some((p) => p.id === me && p.status === 'active')) return { found, notAdded }
  const reported = new Set(l.matches.map((m) => m.arenaMatchId).filter((id): id is string => !!id))
  const since = Date.parse(l.startsAt)
  const byName = new Map<string, LadderEntry[]>()
  for (const p of l.players) {
    if (p.status !== 'active' || p.id === me) continue
    const key = arenaKey(p.arenaName ?? p.name)
    const list = byName.get(key)
    if (list) list.push(p)
    else byName.set(key, [p])
  }
  for (const [key, players] of byName) {
    for (const match of narrow(log.against(key), { since, directOnly: false })) {
      if (reported.has(match.matchId)) continue
      let who = players
      if (who.length > 1) {
        const exact = who.filter((p) => fullKey(p.name) === fullKey(match.opponentFull))
        if (exact.length === 1) who = exact
      }
      const base: FoundMatch = who.length > 1 ? { match, opponent: who[0], candidates: who } : { match, opponent: who[0] }
      if (fitsLadder(l, match, now)) found.push(base)
      const note = logMatchNote(l, match, now, who.length > 1 ? match.opponent : nameOf(who[0].id))
      if (note) notAdded.push({ ...base, note })
    }
  }
  return { found, notAdded }
}
