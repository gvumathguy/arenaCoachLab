/**
 * "My season starts on" (ported from the live app's dashboard_digest.dart): a season runs from
 * the chosen day of one month to the same day of the next. Arena's ranked seasons start on the 1st.
 * Dates are the player's local time, as shown to them.
 */
export interface SeasonRange {
  /** First moment of the season (local midnight). */
  start: Date
  /** First moment of the next season: the range is [start, end). */
  end: Date
  previous: { start: Date; end: Date }
}

/** A saved day, kept to 1–28 so every month has it. */
export function clampSeasonDay(v: unknown): number {
  const n = Math.round(Number(v))
  return Number.isFinite(n) ? Math.min(28, Math.max(1, n)) : 1
}

const startIn = (year: number, month: number, day: number) => new Date(year, month, day)

/** The season `now` falls in, and the one before it. */
export function seasonRange(now: Date, seasonDay: number): SeasonRange {
  const day = clampSeasonDay(seasonDay)
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate())
  let start = startIn(now.getFullYear(), now.getMonth(), day)
  if (start > today) start = startIn(now.getFullYear(), now.getMonth() - 1, day)
  const end = startIn(start.getFullYear(), start.getMonth() + 1, day)
  return { start, end, previous: { start: startIn(start.getFullYear(), start.getMonth() - 1, day), end: start } }
}

/** 1st, 2nd, 3rd, 4th… */
export function ordinal(d: number): string {
  const suffix = d % 10 === 1 && d !== 11 ? 'st' : d % 10 === 2 && d !== 12 ? 'nd' : d % 10 === 3 && d !== 13 ? 'rd' : 'th'
  return `${d}${suffix}`
}
