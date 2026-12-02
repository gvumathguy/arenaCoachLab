import { describe, expect, it } from 'vitest'
import type { LadderMatch, LadderSettings } from '../models'
import { ladderEntriesLine, ladderMatchNote, noteTitle } from './matchNote'

const l = { maxPerOpponentWeek: 2 } as LadderSettings
const base: LadderMatch = { id: 'm', reporterId: 'ana', opponentId: 'ben', winnerId: 'ana', score: '2-1', status: 'confirmed', reportedAt: '2026-11-01T00:00:00Z' }
const nameOf = (id: string) => ({ ana: 'Ana', ben: 'Ben', mod: 'Mo' })[id] ?? 'Former player'
const both = new Set(['ana', 'ben'])
const note = (m: Partial<LadderMatch>, over: { overLimit?: boolean; members?: Set<string>; active?: Set<string> } = {}) =>
  ladderMatchNote(l, { ...base, ...m }, { overLimit: over.overLimit ?? false, members: over.members ?? both, active: over.active ?? both, nameOf })

describe('why a ladder match counts or not (ladder_match_note.dart)', () => {
  it('confirmed: counts', () => {
    expect(note({})).toEqual({ counts: true, waiting: false, label: 'Confirmed', why: 'Both players agree on this result, so it counts toward the standings.' })
  })
  it('from the Arena log: counts right away', () => {
    const n = note({ status: 'pending', arenaMatchId: 'a1' })
    expect(n).toMatchObject({ counts: true, label: 'Counted from the Arena log' })
    expect(n.why).toContain('Read from Ana’s Arena log')
  })
  it('entered by hand: waits for the opponent', () => {
    const n = note({ status: 'pending' })
    expect(n).toMatchObject({ counts: false, waiting: true, label: 'Waiting for Ben: not counted yet' })
    expect(n.why).toContain('it counts once Ben confirms it')
  })
  it('disputed: both entries, and who raised it', () => {
    const n = note({ status: 'disputed', claimWinnerId: 'ben', claimScore: '2-0', escalatedBy: 'ben' })
    expect(n).toMatchObject({ counts: false, waiting: false, label: 'Disputed: not counted' })
    expect(n.why).toContain('Ana says Ana beat Ben 2–1 · Ben says Ben beat Ana 2–0')
    expect(n.why).toContain('Ben asked the mods to settle it.')
  })
  it('a player not approved yet, or gone', () => {
    expect(note({}, { active: new Set(['ana']) }).label).toBe('Not counted: Ben isn’t approved yet')
    expect(note({ opponentId: 'gone' }, { members: both, active: both }).label).toBe('Not counted: Former player left the ladder')
  })
  it('over the weekly limit', () => {
    const n = note({}, { overLimit: true })
    expect(n.label).toBe('Over the weekly limit: not counted')
    expect(n.why).toContain('at most 2 matches a week')
  })
  it('corrected by a mod', () => {
    expect(note({ editedBy: 'mod' })).toMatchObject({ counts: true, label: 'Corrected by a mod', why: 'Mo set this result (as a mod), so it counts as shown.' })
  })
  it('the title over the reason', () => {
    expect(noteTitle(note({}))).toBe('Counts toward the standings')
    expect(noteTitle(note({ status: 'pending' }))).toBe('Doesn’t count yet')
    expect(noteTitle(note({ status: 'disputed' }))).toBe('Doesn’t count')
  })
})

describe('ladderEntriesLine', () => {
  it('says when the opponent has entered nothing yet', () => {
    expect(ladderEntriesLine({ ...base, status: 'disputed' }, nameOf)).toBe('Ana says Ana beat Ben 2–1 · Ben: disputed, no result entered yet')
  })
})
