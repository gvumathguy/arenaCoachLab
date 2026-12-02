/**
 * The Create / Edit ladder form as the live app has it (mtgArenaCoach
 * `ladders_page.dart` LadderFormDialog): its choices, the defaults a new
 * ladder starts with, and how the form's answers become a ladder's settings.
 * Also a ladder's house rules in words (LS `constraints`). Pure: no React.
 */
import type { LadderAccess, LadderPhase, LadderScoring, LadderSettings, RankTier } from '../models'
import { DEFAULT_LATE_PCT, entriesClose, isOver, LADDER_FORMATS, manualStart, scoringLabel, started, WAGER_PCT, WAGER_START } from './rules'

const WEEK_MS = 7 * 86_400_000

export const SEASON_WEEKS = [1, 2, 4, 8, 12] as const
export const LADDER_SIZES = [8, 16, 32, 64, 128, 256] as const
export const PER_WEEK_CHOICES = [0, 1, 2, 3, 5] as const
export const LATE_PCT_CHOICES = [0, 2, 5, 10, 15, 20, 25] as const
export const MAX_PHASES = 6

export const WAGER_RULE =
  `Everyone starts with ${WAGER_START} ladder points. Whoever wins a match takes ${WAGER_PCT}% of the loser’s points as they stand, so beating a leader is worth more. ` +
  'Late joiners start with fewer points (the late-entry penalty), and a disputed result moves nothing until it’s settled. ' +
  'These are ladder points only: never money or anything you can buy.'
export const LATE_RULE =
  'Players who join more than 24 hours after the start have their wins count this much less for each day late, for the whole season (2 days late at 5%: wins count 10% less).'

/** A later format and the week of the season it starts (1: the second week). */
export interface FormPhase {
  format: string
  week: number
}

export interface LadderFormValues {
  name: string
  /** The Lab's season label. */
  season: string
  description: string
  format: string
  phases: FormPhase[]
  bestOf: 1 | 3
  access: LadderAccess
  scoring: LadderScoring
  weeks: number
  maxPlayers: number
  minRank: RankTier | null
  perWeek: number
  latePct: number
  requireLog: boolean
  requireDecklist: boolean
  decklistsPublic: boolean
  /** Starts when the organizer presses Start season. */
  manual: boolean
  /** "On a date": a `datetime-local` value in the organizer's own time ('' until picked). */
  startsOn: string
}

/** A new ladder: best of 3, results from the Arena log, started by the organizer. */
export const newLadderForm = (): LadderFormValues => ({
  name: '', season: 'Season 1', description: '', format: LADDER_FORMATS[0], phases: [], bestOf: 3, access: 'open', scoring: 'elo', weeks: 4, maxPlayers: 32,
  minRank: null, perWeek: 0, latePct: DEFAULT_LATE_PCT, requireLog: true, requireDecklist: false, decklistsPublic: false, manual: true, startsOn: '',
})

const clamp = (n: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, n))
const pad = (n: number) => String(n).padStart(2, '0')

/** A time as a `datetime-local` input holds it (local, to the minute). */
export function localInput(ms: number): string {
  const d = new Date(ms)
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`
}

/** Tomorrow at 8 PM, the default start on a date. */
export function defaultStartsOn(now: number): string {
  const d = new Date(now)
  return localInput(new Date(d.getFullYear(), d.getMonth(), d.getDate() + 1, 20).getTime())
}

/** An existing ladder's settings as the form shows them. */
export function formFromLadder(l: LadderSettings): LadderFormValues {
  const start = Date.parse(l.startsAt)
  const manual = manualStart(l)
  return {
    name: l.name, season: l.season, description: l.description, format: l.format,
    phases: l.phases.map((p) => ({ format: p.format, week: clamp(Math.round((Date.parse(p.from) - start) / WEEK_MS), 1, 52) })),
    bestOf: l.bestOf, access: l.access, scoring: l.scoring, weeks: clamp(Math.ceil((Date.parse(l.endsAt) - start) / WEEK_MS), 1, 52), maxPlayers: l.maxPlayers,
    minRank: l.minRank, perWeek: l.maxPerOpponentWeek, latePct: l.latePenaltyPct, requireLog: l.requireLog, requireDecklist: !!l.requireDecklist,
    decklistsPublic: !!l.decklistsPublic, manual, startsOn: !manual && l.joinBy ? localInput(Date.parse(l.joinBy)) : '',
  }
}

/** The weeks a later format can start on: the second week to the last. */
export const weekChoices = (weeks: number) => Array.from({ length: Math.max(1, weeks - 1) }, (_, i) => i + 1)

/** "Add another format later in the season": a different format, a week after the last one. */
export function addPhase(f: LadderFormValues): LadderFormValues {
  if (f.phases.length >= MAX_PHASES || f.weeks <= 1) return f
  const last = f.phases[f.phases.length - 1]
  const format = LADDER_FORMATS.find((x) => x !== (last?.format ?? f.format)) ?? LADDER_FORMATS[0]
  return { ...f, phases: [...f.phases, { format, week: clamp((last?.week ?? 0) + 1, 1, f.weeks - 1) }] }
}

/**
 * The form's answers as settings, the season counted from `start` (now for a
 * new ladder; an edited one keeps its own start). "I start it" leaves entries
 * open to the season's end, which is how a ladder waits for Start season.
 */
export function formToInput(f: LadderFormValues, start: number) {
  const end = start + f.weeks * WEEK_MS
  const iso = (ms: number) => new Date(ms).toISOString()
  const phases: LadderPhase[] = f.phases
    .filter((p) => p.week >= 1 && p.week < f.weeks)
    .map((p) => ({ format: p.format, from: iso(start + p.week * WEEK_MS) }))
    .sort((a, b) => Date.parse(a.from) - Date.parse(b.from))
  const picked = f.startsOn ? new Date(f.startsOn).getTime() : NaN
  return {
    name: f.name.trim(), season: f.season.trim(), description: f.description.trim(), format: f.format, phases, bestOf: f.bestOf, access: f.access, scoring: f.scoring,
    maxPlayers: f.maxPlayers, startsAt: iso(start), endsAt: iso(end), joinBy: f.manual ? iso(end) : Number.isFinite(picked) ? iso(picked) : null,
    minRank: f.minRank, maxPerOpponentWeek: f.perWeek, latePenaltyPct: f.latePct, requireLog: f.requireLog, requireDecklist: f.requireDecklist,
    decklistsPublic: f.requireDecklist && f.decklistsPublic,
  }
}

const SHORT = new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' })
const MINUTE = 60_000

/** Editing: the "On a date" answer is still the ladder's own start date (or its lack of one), not a new pick. */
export function startsOnUnchanged(f: LadderFormValues, current: LadderSettings | undefined): boolean {
  if (!current || f.manual || manualStart(current)) return false
  return f.startsOn === (current.joinBy ? localInput(Date.parse(current.joinBy)) : '')
}

/** What the "Starts on" picker allows: from now (or the ladder's start) to just before the season ends. */
export function startsOnRange(f: LadderFormValues, start: number, now: number): { min: string; max: string } {
  return { min: localInput(Math.max(now, start)), max: localInput(start + f.weeks * WEEK_MS - MINUTE) }
}

/**
 * What stops the form from being saved ('' when nothing does). "On a date"
 * needs a date from now to before the season's end, as the live app's picker
 * allows; an edited ladder may keep the date it already has.
 */
export function ladderFormProblem(f: LadderFormValues, at: { start: number; now: number; current?: LadderSettings }): string {
  if (!f.name.trim()) return 'Give the ladder a name.'
  if (f.manual) return ''
  const kept = startsOnUnchanged(f, at.current)
  // A ladder with no start date keeps none: play runs from when it was made.
  if (kept && !f.startsOn) return ''
  const picked = f.startsOn ? new Date(f.startsOn).getTime() : NaN
  if (!Number.isFinite(picked)) return 'Pick the date and time the season starts.'
  const end = at.start + f.weeks * WEEK_MS
  if (picked >= end) return `The season must start before it ends (${SHORT.format(new Date(end))}). Pick an earlier start or a longer season.`
  const earliest = Math.floor(Math.max(at.now, at.start) / MINUTE) * MINUTE
  if (!kept && picked < earliest) return 'The season can’t start in the past. Pick a later date.'
  return ''
}

/**
 * Editing a ladder whose season is under way (the live app allows it): the
 * changes worth asking about before they are saved, in words.
 */
export function editWarnings(l: LadderSettings, next: Pick<LadderSettings, 'format' | 'scoring' | 'endsAt' | 'joinBy' | 'startsAt'>, now: number): string[] {
  if (isOver(l, now)) return []
  const running = started(l, now)
  const after = { ...l, ...next }
  return [
    ...(running && !started(after, now) ? ['The season has started. With this change it waits for Start season again, and no match counts until then.'] : []),
    ...(Date.parse(next.endsAt) <= now ? ['The new season length ends the season at once: its end date has already passed.'] : []),
    ...(running && next.format !== l.format ? [`The format changes from ${l.format} to ${next.format} while the season is under way.`] : []),
    ...(running && next.scoring !== l.scoring
      ? [`The ranking changes from ${scoringLabel(l.scoring)} to ${scoringLabel(next.scoring)}: every player’s standing is worked out again from the matches so far.`]
      : []),
  ]
}

/** A ladder's constraints in words, for its page (LS `constraints`). */
export function houseRules(l: LadderSettings): string[] {
  const wager = l.scoring === 'wager'
  const n = l.maxPerOpponentWeek
  const late = l.latePenaltyPct
  const close = entriesClose(l)
  return [
    ...(l.minRank ? [`${l.minRank} rank or higher to join`] : []),
    ...(n > 0 ? [`At most ${n} match${n === 1 ? '' : 'es'} against the same opponent a week`] : []),
    ...(wager ? [`Wager: a win takes ${WAGER_PCT}% of the loser’s ladder points (no money involved)`] : []),
    ...(late > 0 && l.joinBy
      ? [wager
        ? `Joining late: after a 24-hour grace period, you start with ${late}% fewer points for each day late`
        : `Joining late: after a 24-hour grace period, wins count ${late}% less for each day late`]
      : []),
    ...(l.requireLog ? ['Matches must come from your synced Arena log'] : []),
    ...(l.requireDecklist ? [l.decklistsPublic ? 'Decklist required to join (players see each other’s lists)' : 'Decklist required to join (seen by the organizer and mods)'] : []),
    ...(close !== null ? [`Entries close ${SHORT.format(new Date(close))}`] : []),
  ]
}
