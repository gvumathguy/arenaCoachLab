import { describe, expect, it } from 'vitest'
import { clampSeasonDay, ordinal, seasonRange } from './season'

// Local dates on purpose: a season is shown in the player's own time, and these pass in any zone.
const d = (y: number, m: number, day: number, h = 12) => new Date(y, m - 1, day, h)

describe('season', () => {
  it('starts on the 1st by default: the calendar month', () => {
    const r = seasonRange(d(2026, 12, 2), 1)
    expect(r.start).toEqual(new Date(2026, 11, 1))
    expect(r.end).toEqual(new Date(2027, 0, 1))
    expect(r.previous).toEqual({ start: new Date(2026, 10, 1), end: new Date(2026, 11, 1) })
  })

  it('starts on the chosen day, going back a month when that day is still ahead', () => {
    expect(seasonRange(d(2026, 12, 20), 15)).toMatchObject({ start: new Date(2026, 11, 15), end: new Date(2027, 0, 15) })
    expect(seasonRange(d(2026, 12, 2), 15)).toMatchObject({ start: new Date(2026, 10, 15), end: new Date(2026, 11, 15) })
    expect(seasonRange(d(2026, 12, 15, 0), 15).start).toEqual(new Date(2026, 11, 15))
  })

  it('crosses a year', () => {
    expect(seasonRange(d(2027, 1, 3), 10)).toMatchObject({ start: new Date(2026, 11, 10), end: new Date(2027, 0, 10) })
  })

  it('keeps the day between 1 and 28', () => {
    expect(clampSeasonDay(0)).toBe(1)
    expect(clampSeasonDay(31)).toBe(28)
    expect(clampSeasonDay(14.6)).toBe(15)
    expect(clampSeasonDay(Number.NaN)).toBe(1)
    expect(clampSeasonDay('7')).toBe(7)
  })

  it('names days as the live app does', () => {
    expect([1, 2, 3, 4, 11, 12, 13, 21, 22, 23, 28].map(ordinal)).toEqual(['1st', '2nd', '3rd', '4th', '11th', '12th', '13th', '21st', '22nd', '23rd', '28th'])
  })
})
