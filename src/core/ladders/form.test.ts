import { describe, expect, it } from 'vitest'
import type { LadderSettings } from '../models'
import { addPhase, editWarnings, formFromLadder, ladderFormProblem, startsOnRange, formToInput, houseRules, localInput, newLadderForm, weekChoices } from './form'

const DAY = 86_400_000
const START = Date.parse('2026-11-01T00:00:00Z')
const iso = (ms: number) => new Date(ms).toISOString()
const ladder = (over: Partial<LadderSettings> = {}): LadderSettings => ({
  id: 'l', name: 'League', season: 'Season 2', description: 'Rules', format: 'Historic', phases: [], bestOf: 1, access: 'approve', scoring: 'wager',
  maxPlayers: 64, startsAt: iso(START), endsAt: iso(START + 56 * DAY), joinBy: iso(START + 56 * DAY), status: 'active', locked: false, ownerId: 'you',
  ownerName: 'You', mods: [], minRank: 'Gold', maxPerOpponentWeek: 2, latePenaltyPct: 10, requireLog: false, requireDecklist: true, decklistsPublic: true, ...over,
})

describe('a new ladder’s defaults are the live app’s', () => {
  it('Best of 3, anyone joins, Elo, 4 weeks, 32 players, 5% late penalty, log only, no decklist, the organizer starts it', () => {
    expect(newLadderForm()).toEqual({
      name: '', season: 'Season 1', description: '', format: 'Standard', phases: [], bestOf: 3, access: 'open', scoring: 'elo', weeks: 4, maxPlayers: 32,
      minRank: null, perWeek: 0, latePct: 5, requireLog: true, requireDecklist: false, decklistsPublic: false, manual: true, startsOn: '',
    })
  })
  it('“I start it”: entries stay open until the season’s end, so play waits for Start season', () => {
    const input = formToInput({ ...newLadderForm(), name: ' Lunch ', description: ' Bo3 ' }, START)
    expect(input).toMatchObject({
      name: 'Lunch', description: 'Bo3', bestOf: 3, requireLog: true, startsAt: iso(START), endsAt: iso(START + 28 * DAY), joinBy: iso(START + 28 * DAY), phases: [],
    })
  })
  it('“On a date”: play starts then (the picker’s local time)', () => {
    const startsOn = localInput(START + 3 * DAY)
    const input = formToInput({ ...newLadderForm(), name: 'L', manual: false, startsOn }, START)
    expect(input.joinBy).toBe(new Date(startsOn).toISOString())
  })
  it('“On a date” with no date picked leaves entries open all season, play from the start', () => {
    expect(formToInput({ ...newLadderForm(), name: 'L', manual: false }, START).joinBy).toBeNull()
  })
})

describe('later formats', () => {
  it('each starts on its week, in order, and one past the season’s end is dropped', () => {
    const f = { ...newLadderForm(), name: 'L', phases: [{ format: 'Timeless', week: 3 }, { format: 'Pioneer', week: 1 }, { format: 'Brawl', week: 4 }] }
    expect(formToInput(f, START).phases).toEqual([{ format: 'Pioneer', from: iso(START + 7 * DAY) }, { format: 'Timeless', from: iso(START + 21 * DAY) }])
  })
  it('Add picks a different format, a week after the last one, inside the season; up to 6', () => {
    let f = newLadderForm()
    f = addPhase(f)
    expect(f.phases).toEqual([{ format: 'Pioneer', week: 1 }])
    f = addPhase(f)
    expect(f.phases[1]).toEqual({ format: 'Standard', week: 2 })
    for (let i = 0; i < 8; i++) f = addPhase(f)
    expect(f.phases).toHaveLength(6)
    expect(f.phases[5].week).toBe(3)
    expect(addPhase({ ...newLadderForm(), weeks: 1 }).phases).toEqual([])
  })
  it('a phase picks from week 2 to the last week', () => {
    expect(weekChoices(4)).toEqual([1, 2, 3])
    expect(weekChoices(1)).toEqual([1])
  })
})

describe('editing', () => {
  it('reads a ladder back into the form', () => {
    const f = formFromLadder(ladder({ phases: [{ format: 'Pioneer', from: iso(START + 14 * DAY) }] }))
    expect(f).toMatchObject({
      name: 'League', season: 'Season 2', description: 'Rules', format: 'Historic', phases: [{ format: 'Pioneer', week: 2 }], bestOf: 1, access: 'approve',
      scoring: 'wager', weeks: 8, maxPlayers: 64, minRank: 'Gold', perWeek: 2, latePct: 10, requireLog: false, requireDecklist: true, decklistsPublic: true,
      manual: true, startsOn: '',
    })
  })
  it('a ladder with a start date (or one already started) shows that date', () => {
    const at = START + 2 * DAY
    expect(formFromLadder(ladder({ joinBy: iso(at) }))).toMatchObject({ manual: false, startsOn: localInput(at) })
    expect(formFromLadder(ladder({ joinBy: null }))).toMatchObject({ manual: false, startsOn: '' })
  })
  it('saving keeps the start: the season’s end and the phases are counted from it, not from today', () => {
    const l = ladder({ joinBy: iso(START + 2 * DAY) })
    const edit = formToInput({ ...formFromLadder(l), weeks: 12, phases: [{ format: 'Pioneer', week: 2 }] }, Date.parse(l.startsAt))
    expect(edit).toMatchObject({ endsAt: iso(START + 84 * DAY), joinBy: iso(START + 2 * DAY), phases: [{ format: 'Pioneer', from: iso(START + 14 * DAY) }] })
  })
  it('an odd season length (set in the live app) is kept as its own choice', () => {
    expect(formFromLadder(ladder({ endsAt: iso(START + 20 * DAY) })).weeks).toBe(3)
  })
})

describe('house rules', () => {
  it('says each constraint in the live app’s words', () => {
    const rules = houseRules(ladder({ joinBy: iso(START + 2 * DAY) }))
    expect(rules.slice(0, 5)).toEqual([
      'Gold rank or higher to join',
      'At most 2 matches against the same opponent a week',
      'Wager: a win takes 8% of the loser’s ladder points (no money involved)',
      'Joining late: after a 24-hour grace period, you start with 10% fewer points for each day late',
      'Decklist required to join (players see each other’s lists)',
    ])
    expect(rules[5]).toMatch(/^Entries close /)
  })
  it('an open Elo ladder with a log rule and private lists', () => {
    expect(houseRules(ladder({ access: 'open', scoring: 'elo', minRank: null, maxPerOpponentWeek: 1, requireLog: true, decklistsPublic: false, joinBy: iso(START + DAY) }))).toEqual([
      'At most 1 match against the same opponent a week',
      'Joining late: after a 24-hour grace period, wins count 10% less for each day late',
      'Matches must come from your synced Arena log',
      'Decklist required to join (seen by the organizer and mods)',
    ])
    expect(houseRules(ladder({ access: 'open', scoring: 'elo', minRank: null, maxPerOpponentWeek: 0, requireDecklist: false, joinBy: null }))).toEqual([])
  })
})

describe('the start date is checked', () => {
  const NOW = START + 3 * DAY
  const f = (over: Partial<ReturnType<typeof newLadderForm>> = {}) => ({ ...newLadderForm(), name: 'L', manual: false, ...over })
  it('“On a date” needs a date', () => {
    expect(ladderFormProblem(f(), { start: NOW, now: NOW })).toBe('Pick the date and time the season starts.')
    expect(ladderFormProblem(f({ manual: true }), { start: NOW, now: NOW })).toBe('')
  })
  it('not in the past, and before the season ends', () => {
    expect(ladderFormProblem(f({ startsOn: localInput(NOW - DAY) }), { start: NOW, now: NOW })).toBe('The season can’t start in the past. Pick a later date.')
    expect(ladderFormProblem(f({ startsOn: localInput(NOW + DAY) }), { start: NOW, now: NOW })).toBe('')
    expect(ladderFormProblem(f({ startsOn: localInput(NOW + 28 * DAY) }), { start: NOW, now: NOW })).toMatch(/^The season must start before it ends \(/)
  })
  it('editing: a start date that isn’t touched stays, even though it has passed', () => {
    const l = ladder({ joinBy: iso(START + DAY) })
    expect(ladderFormProblem(formFromLadder(l), { start: START, now: NOW, current: l })).toBe('')
    expect(ladderFormProblem({ ...formFromLadder(l), startsOn: localInput(START + 2 * DAY) }, { start: START, now: NOW, current: l })).toBe('The season can’t start in the past. Pick a later date.')
  })
  it('editing: shortening the season past its start date says so instead of quietly waiting for Start season', () => {
    const l = ladder({ joinBy: iso(START + 20 * DAY) })
    expect(ladderFormProblem({ ...formFromLadder(l), weeks: 2 }, { start: START, now: NOW, current: l })).toMatch(/^The season must start before it ends \(/)
  })
  it('the picker runs from now (or the ladder’s start) to just before the season’s end', () => {
    expect(startsOnRange(f(), START, NOW)).toEqual({ min: localInput(NOW), max: localInput(START + 28 * DAY - 60_000) })
    expect(startsOnRange(f(), NOW + DAY, NOW).min).toBe(localInput(NOW + DAY))
  })
})

describe('editing a season that has started asks before it changes what counts', () => {
  const NOW = START + 10 * DAY
  const l = ladder({ joinBy: iso(START + DAY), scoring: 'elo', format: 'Standard' })
  const edit = (over: Partial<ReturnType<typeof formFromLadder>> = {}) => formToInput({ ...formFromLadder(l), ...over }, START)
  it('nothing to ask for an ordinary edit, or before the season starts', () => {
    expect(editWarnings(l, edit({ name: 'New name', maxPlayers: 128 }), NOW)).toEqual([])
    expect(editWarnings(ladder(), formToInput({ ...formFromLadder(ladder()), scoring: 'elo' }, START), NOW)).toEqual([])
  })
  it('un-starting the season', () => {
    expect(editWarnings(l, edit({ manual: true, startsOn: '' }), NOW)).toEqual([
      'The season has started. With this change it waits for Start season again, and no match counts until then.',
    ])
  })
  it('an end that has already passed', () => {
    expect(editWarnings(l, edit({ weeks: 1 }), NOW)).toEqual(['The new season length ends the season at once: its end date has already passed.'])
  })
  it('a different format or ranking', () => {
    expect(editWarnings(l, edit({ format: 'Pioneer', scoring: 'points' }), NOW)).toEqual([
      'The format changes from Standard to Pioneer while the season is under way.',
      'The ranking changes from Elo to Points: every player’s standing is worked out again from the matches so far.',
    ])
  })
})
