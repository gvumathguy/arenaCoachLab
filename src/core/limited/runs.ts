import { groupMatches, matchOutcome } from '../analysis/util'
import { classifyEvent, cleanEventName } from '../log/eventFormat'
import type { Deck, LimitedRun, MatchResult } from '../models'
import { gameFormat } from '../stats'

/**
 * Limited runs worked out from games, as the live app does (limited_stats.dart `groupRuns`).
 * Arena's log has no "run" record: a run is one event entry, so the matches of one event
 * played with one deck, in time order, until the event ends.
 */

interface Rules {
  maxWins?: number
  maxLosses?: number
  maxMatches?: number
  trophyWins: number
  /** Unset: any number of losses (7–2 is still a trophy). */
  trophyLosses?: number
}

/** Bo1 events (Premier, Quick, Sealed, Cube): 7 wins or 3 losses; the trophy is 7 wins. */
const BO1: Rules = { maxWins: 7, maxLosses: 3, trophyWins: 7 }
/** Bo3 events (Traditional Draft and Sealed): three matches; the trophy is 3–0. */
const BO3: Rules = { maxMatches: 3, trophyWins: 3, trophyLosses: 0 }

type RunShape = Pick<LimitedRun, 'bo' | 'kind' | 'wins' | 'losses'>

const rulesOf = (r: Pick<LimitedRun, 'bo' | 'kind'>): Rules => (r.bo === 'Bo3' || r.kind.startsWith('Traditional') ? BO3 : BO1)

const over = (r: RunShape) => {
  const x = rulesOf(r)
  return (x.maxWins != null && r.wins >= x.maxWins) || (x.maxLosses != null && r.losses >= x.maxLosses) || (x.maxMatches != null && r.wins + r.losses >= x.maxMatches)
}

/** The event's top prize: 7 wins, or 3–0 in a Bo3 event. */
export function isTrophy(r: RunShape): boolean {
  const x = rulesOf(r)
  return r.wins >= x.trophyWins && (x.trophyLosses == null || r.losses <= x.trophyLosses)
}

/** How many wins and losses the event has room for (to draw a run as slots): 7 and 3, or 3 and 3. */
export function runSlots(r: Pick<LimitedRun, 'bo' | 'kind'>): { wins: number; losses: number } {
  const x = rulesOf(r)
  return { wins: x.maxWins ?? x.maxMatches ?? x.trophyWins, losses: x.maxLosses ?? x.maxMatches ?? 3 }
}

/** A run's games, oldest first: by its matches (the player's runs) or the games' own run id (demo data). */
export function gamesOfRun(run: Pick<LimitedRun, 'id' | 'matchIds'>, games: readonly MatchResult[]): MatchResult[] {
  const ids = run.matchIds ? new Set(run.matchIds) : null
  return games
    .filter((g) => (ids ? ids.has(g.matchId ?? g.id) : g.runId === run.id))
    .sort(inOrder)
}

const inOrder = (a: MatchResult, b: MatchResult) => a.playedAt.localeCompare(b.playedAt) || (a.gameNo ?? 1) - (b.gameNo ?? 1)

/** Every run's games (oldest first) in one pass over `games`: what `gamesOfRun` gives per run. Runs with no game here have no entry. */
export function gamesByRun(runs: readonly Pick<LimitedRun, 'id' | 'matchIds'>[], games: readonly MatchResult[]): Map<string, MatchResult[]> {
  const byMatch = new Map<string, string[]>()
  const byOwnId = new Set<string>()
  for (const r of runs) {
    if (!r.matchIds) byOwnId.add(r.id)
    else for (const id of r.matchIds) byMatch.set(id, [...(byMatch.get(id) ?? []), r.id])
  }
  const out = new Map<string, MatchResult[]>()
  const add = (id: string, g: MatchResult) => {
    const gs = out.get(id)
    if (gs) gs.push(g)
    else out.set(id, [g])
  }
  for (const g of games) {
    for (const id of byMatch.get(g.matchId ?? g.id) ?? []) add(id, g)
    if (g.runId && byOwnId.has(g.runId)) add(g.runId, g)
  }
  for (const gs of out.values()) gs.sort(inOrder)
  return out
}

/**
 * The runs among `shown`, a filtered part of the Limited games `all` (a period, Bo1 only…). As the
 * live app does (limited_page.dart `_runsOf(inPeriod)`), runs are regrouped from the games left, so
 * a run the filter cuts counts only its games in the filter. A regrouped run keeps the id of the
 * run it is part of, so it still opens. Demo runs (given, not worked out) are recounted the same
 * way and keep their prize only when whole. With every game shown, `runs` itself.
 */
export function runsAmong(runs: readonly LimitedRun[], all: readonly MatchResult[], shown: readonly MatchResult[], deckOf: (id: string) => Pick<Deck, 'format'> | undefined): readonly LimitedRun[] {
  if (shown.length === all.length) return runs
  if (runs.some((r) => r.matchIds)) {
    const owner = new Map(runs.flatMap((r) => (r.matchIds ?? []).map((id) => [id, r.id] as const)))
    return buildRuns(shown, deckOf).map((r) => ({ ...r, id: owner.get(r.matchIds?.[0] ?? '') ?? r.id }))
  }
  const whole = gamesByRun(runs, all)
  const left = gamesByRun(runs, shown)
  return runs.flatMap((r) => {
    const gs = left.get(r.id)
    if (!gs) return []
    if (gs.length === whole.get(r.id)?.length) return [r]
    const outcomes = groupMatches(gs).map(matchOutcome)
    const cut = { ...r, wins: outcomes.filter((o) => o === 'win').length, losses: outcomes.filter((o) => o === 'loss').length, gems: undefined }
    const done = over(cut)
    return [{ ...cut, active: !done, status: done ? ('finished' as const) : ('inProgress' as const) }]
  })
}

/**
 * The Limited games among `games` as runs, oldest first. A new entry of an event while an
 * earlier one is unfinished ends the earlier one (`dropped`); the newest unfinished entry of
 * each event is in progress. A drawn or undecided match is neither a win nor a loss.
 */
export function buildRuns(games: readonly MatchResult[], deckOf: (id: string) => Pick<Deck, 'format'> | undefined): LimitedRun[] {
  const limited = games.filter((g) => gameFormat(g, deckOf) === 'Limited')
  const runs: (LimitedRun & { key: string; matchIds: string[] })[] = []
  /** The run still open for each event. */
  const open = new Map<string, (typeof runs)[number]>()
  for (const m of groupMatches(limited)) {
    const g = m[0]
    const event = g.eventId ?? g.eventName ?? ''
    const key = `${event}|${g.deckId}`
    let run = open.get(event)
    if (run && (run.key !== key || over(run))) {
      if (!over(run)) Object.assign(run, { status: 'dropped', active: false })
      run = undefined
    }
    if (!run) {
      const ev = classifyEvent(g.eventId)
      const kind = ev.limitedKind ?? 'Limited event'
      const matchId = g.matchId ?? g.id
      run = {
        key,
        id: `run-${matchId.replace(/[^A-Za-z0-9_-]/g, '-')}`,
        kind,
        // The set code; an event with no set (a cube, a special event) goes by its name.
        setName: ev.setCode ?? (g.eventId ? cleanEventName(g.eventId) : (g.eventName ?? kind)),
        startedAt: g.playedAt,
        wins: 0,
        losses: 0,
        active: true,
        status: 'inProgress',
        bo: g.bo === 'Bo3' || kind.startsWith('Traditional') ? 'Bo3' : 'Bo1',
        deckId: g.deckId,
        matchIds: [],
        picks: [],
      }
      runs.push(run)
      open.set(event, run)
    }
    run.matchIds.push(g.matchId ?? g.id)
    // A Bo3 the log cuts short (no result from Arena, neither side at two games) is undecided, not a loss.
    const games = (won: boolean) => m.filter((x) => !x.draw && x.won === won).length
    const arena = m.find((x) => x.matchOutcome)?.matchOutcome
    const o = arena ?? (run.bo === 'Bo3' ? (games(true) >= 2 ? 'win' : games(false) >= 2 ? 'loss' : undefined) : matchOutcome(m))
    if (o === 'win') run.wins++
    else if (o === 'loss') run.losses++
    if (over(run)) Object.assign(run, { status: 'finished', active: false })
  }
  return runs.map(({ key: _key, ...run }) => run)
}
