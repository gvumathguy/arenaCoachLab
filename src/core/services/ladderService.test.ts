import { afterEach, describe, expect, it, vi } from 'vitest'
import { DAY_MS, NOW_MS } from '../clock'
import { FIXTURE_LADDERS } from '../data/ladders'
import { ladderStandings } from '../ladders/rules'
import type { LadderRecord } from '../models'
import { InMemoryLadderService, LADDERS_KEY, LadderError, YOU_ID, type LadderServiceOptions } from './ladderService'

afterEach(() => { vi.useRealTimers(); vi.restoreAllMocks() })

/** A Map-backed store (the app passes localStorage). */
function memoryStore() {
  const m = new Map<string, string>()
  return { m, getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v), removeItem: (k: string) => void m.delete(k) }
}
const make = (opts: LadderServiceOptions = {}, data: LadderRecord[] = FIXTURE_LADDERS) =>
  new InMemoryLadderService(data, { confirmDelayMs: 0, now: () => NOW_MS, ...opts })
const err = (p: Promise<unknown>) => p.then(() => { throw new Error('expected a LadderError') }, (e: unknown) => {
  expect(e).toBeInstanceOf(LadderError)
  return (e as Error).message
})

describe('reads', () => {
  it('list() is the same array until something changes', async () => {
    const s = make()
    const a = s.list()
    expect(s.list()).toBe(a)
    await s.setReady('friday', true)
    expect(s.list()).not.toBe(a)
  })
  it('players carry rating, wins and losses derived from the matches (none stored)', () => {
    const s = make()
    for (const rec of FIXTURE_LADDERS) {
      const l = s.get(rec.id)!
      for (const row of ladderStandings(rec, rec.players, rec.matches)) {
        const p = l.players.find((x) => x.id === row.player.id)!
        expect([p.rating, p.wins, p.losses, p.latePct]).toEqual([row.rating, row.wins, row.losses, row.latePct])
      }
    }
    expect(s.player('friday', YOU_ID)!.you).toBe(true)
    expect(s.player('friday', 'nope')).toBeUndefined()
  })
  it('fixtures: someone else’s Elo ladder with a pending and a disputed result, your Points ladder with a join request, an ended Wager ladder', () => {
    const s = make()
    const fnl = s.get('friday')!
    expect(fnl).toMatchObject({ name: 'Friday Night League', scoring: 'elo', status: 'active' })
    expect(fnl.ownerId).not.toBe(YOU_ID)
    expect(fnl.matches.some((m) => m.status === 'pending' && m.opponentId === YOU_ID)).toBe(true)
    expect(fnl.matches.some((m) => m.status === 'disputed' && (m.reporterId === YOU_ID || m.opponentId === YOU_ID))).toBe(true)
    const office = s.get('office')!
    expect(office).toMatchObject({ ownerId: YOU_ID, access: 'approve', scoring: 'points' })
    expect(office.players.filter((p) => p.status === 'pending')).toHaveLength(1)
    const past = s.list().find((l) => l.scoring === 'wager')!
    expect(past.status).toBe('ended')
    expect(past.players.some((p) => p.you)).toBe(true)
  })
  it('inviteLink is a Lab route with who shared it', () => {
    expect(make().inviteLink('friday', 'Ana B')).toBe('/app/ladders/friday?by=Ana%20B')
  })
})

describe('creating', () => {
  it('the Lab user is an Organizer by default; one ladder you run already, so one more is allowed, then the limit', async () => {
    const s = make()
    expect(s.canCreate()).toBe(true)
    const id = await s.create({ name: '  Lunch League ' })
    const l = s.get(id)!
    expect(l).toMatchObject({ name: 'Lunch League', ownerId: YOU_ID, season: 'Season 1', scoring: 'elo', bestOf: 1, access: 'open', status: 'active', latePenaltyPct: 5 })
    expect(l.players).toEqual([expect.objectContaining({ id: YOU_ID, you: true, status: 'active', rating: 1500 })])
    expect(s.canCreate()).toBe(false)
    // Still an Organizer: Create ladder stays, and says the limit.
    expect(s.mayCreate()).toBe(true)
    expect(await err(s.create({ name: 'Third' }))).toBe('You can run 2 ladders at once. End or delete one to start another.')
  })
  it('admins are exempt from the limit; non-organizers can’t create', async () => {
    const admin = make({ isAdmin: () => true })
    await admin.create({ name: 'A' })
    await admin.create({ name: 'B' })
    expect(admin.canCreate()).toBe(true)
    const player = make({ organizer: false })
    expect(player.canCreate()).toBe(false)
    expect(player.mayCreate()).toBe(false)
    expect(await err(player.create({ name: 'X' }))).toMatch(/admins and Organizers/)
  })
  it('an approve-entry ladder still lets its creator in; settings are checked and clamped', async () => {
    const s = make({ isAdmin: () => true })
    const id = await s.create({ name: 'Club', access: 'approve', scoring: 'wager', bestOf: 3, latePenaltyPct: 80, maxPerOpponentWeek: 2 })
    expect(s.get(id)!.players[0].status).toBe('active')
    expect(s.get(id)!.latePenaltyPct).toBe(50)
    expect(await err(s.create({ name: '' }))).toBe('Give the ladder a name.')
    expect(await err(s.create({ name: 'x'.repeat(61) }))).toMatch(/60/)
    expect(await err(s.create({ name: 'Y', startsAt: new Date(NOW_MS).toISOString(), endsAt: new Date(NOW_MS - DAY_MS).toISOString() }))).toMatch(/end after it starts/)
  })
})

describe('who can run a ladder', () => {
  it('only the creator, a mod or an admin changes someone else’s ladder', async () => {
    const s = make()
    expect(await err(s.setStatus('friday', 'paused'))).toMatch(/organizer, a mod or an admin/)
    expect(await err(s.setLocked('friday', true))).toMatch(/organizer, a mod or an admin/)
    expect(await err(s.addPlayer('friday', 'Riley'))).toMatch(/organizer, a mod or an admin/)
    expect(await err(s.update('friday', { name: 'Mine now' }))).toMatch(/organizer, a mod or an admin/)
    expect(await err(s.deleteLadder('friday'))).toMatch(/organizer or an admin/)
    const admin = make({ isAdmin: () => true })
    await admin.setStatus('friday', 'paused')
    expect(admin.get('friday')!.status).toBe('paused')
  })
  it('a mod runs it but can’t pick mods or delete it', async () => {
    const data = structuredClone(FIXTURE_LADDERS)
    data.find((l) => l.id === 'friday')!.mods = [YOU_ID]
    const s = make({}, data)
    await s.setLocked('friday', true)
    expect(s.get('friday')!.locked).toBe(true)
    expect(await err(s.setMods('friday', []))).toMatch(/organizer or an admin/)
    expect(await err(s.deleteLadder('friday'))).toMatch(/organizer or an admin/)
  })
  it('your own ladder: edit, mods, start season, end, delete', async () => {
    const s = make()
    await s.update('office', { name: 'Office Ladder II', latePenaltyPct: 99 })
    expect(s.get('office')).toMatchObject({ name: 'Office Ladder II', latePenaltyPct: 50 })
    const other = s.get('office')!.players.find((p) => !p.you && p.status === 'active')!
    await s.setMods('office', [other.id])
    expect(s.get('office')!.mods).toEqual([other.id])
    await s.setStatus('office', 'ended')
    expect(s.get('office')!.status).toBe('ended')
    await s.deleteLadder('office')
    expect(s.get('office')).toBeUndefined()
  })
})

describe('start season', () => {
  it('a ladder waiting for Start season opens play now; one already started or over can’t', async () => {
    const s = make()
    const iso = (ms: number) => new Date(ms).toISOString()
    // Waiting for the organizer: entries close when the season ends (live manualStart).
    const id = await s.create({ name: 'Waiting', startsAt: iso(NOW_MS - DAY_MS), endsAt: iso(NOW_MS + 20 * DAY_MS), joinBy: iso(NOW_MS + 20 * DAY_MS) })
    await s.startSeason(id)
    expect(s.get(id)!.joinBy).toBe(iso(NOW_MS))
    expect(await err(s.startSeason(id))).toBe('The season has already started.')
    expect(await err(s.startSeason('office'))).toBe('The season has already started.')
    const admin = make({ isAdmin: () => true })
    expect(await err(admin.startSeason('summer'))).toBe('This ladder’s season is over.')
  })
})

describe('players', () => {
  it('approve a join request; remove a player', async () => {
    const s = make()
    const req = s.get('office')!.players.find((p) => p.status === 'pending')!
    await s.approve('office', req.id)
    expect(s.player('office', req.id)!.status).toBe('active')
    await s.removePlayer('office', req.id)
    expect(s.player('office', req.id)).toBeUndefined()
  })
  it('addPlayer (Lab only) adds a made-up active player once', async () => {
    const s = make()
    await s.addPlayer('office', 'Riley')
    expect(await err(s.addPlayer('office', 'riley'))).toMatch(/already/)
    expect(s.get('office')!.players.filter((p) => p.name === 'Riley')).toHaveLength(1)
  })
  it('join: open joins at once, approve-entry asks; leave; rank, locked, full and ended are refused', async () => {
    const data = structuredClone(FIXTURE_LADDERS)
    const fnl = data.find((l) => l.id === 'friday')!
    fnl.players = fnl.players.filter((p) => !p.you)
    fnl.matches = fnl.matches.filter((m) => m.reporterId !== YOU_ID && m.opponentId !== YOU_ID)
    const s = make({}, data)
    await s.join('friday')
    expect(s.player('friday', YOU_ID)).toMatchObject({ status: 'active', joinedAt: new Date(NOW_MS).toISOString() })
    await s.leave('friday')
    expect(s.player('friday', YOU_ID)).toBeUndefined()
    fnl.minRank = 'Diamond'
    const ranked = make({}, data)
    expect(await err(ranked.join('friday', { rank: 'Gold' }))).toBe('This ladder needs Diamond rank or higher. Sync after a ranked game to update your rank.')
    fnl.minRank = null
    fnl.locked = true
    expect(await err(make({}, data).join('friday'))).toMatch(/isn’t taking new players/)
    fnl.locked = false
    fnl.maxPlayers = fnl.players.filter((p) => p.status === 'active').length
    expect(await err(make({}, data).join('friday'))).toBe('Ladder full')
  })
})

describe('results: report, confirm, dispute', () => {
  it('confirming a pending result against you makes it count', async () => {
    const s = make()
    const m = s.get('friday')!.matches.find((x) => x.status === 'pending' && x.opponentId === YOU_ID)!
    const before = s.player('friday', YOU_ID)!.losses + s.player('friday', YOU_ID)!.wins
    await s.confirm('friday', m.id, true)
    expect(s.get('friday')!.matches.find((x) => x.id === m.id)!.status).toBe('confirmed')
    expect(s.player('friday', YOU_ID)!.losses + s.player('friday', YOU_ID)!.wins).toBe(before + 1)
  })
  it('disputing it leaves it out; only the opponent decides a pending one', async () => {
    const s = make()
    const m = s.get('friday')!.matches.find((x) => x.status === 'pending' && x.opponentId === YOU_ID)!
    await s.confirm('friday', m.id, false)
    expect(s.get('friday')!.matches.find((x) => x.id === m.id)!.status).toBe('disputed')
    await s.raiseToMods('friday', m.id)
    expect(s.get('friday')!.matches.find((x) => x.id === m.id)!.escalatedBy).toBe(YOU_ID)
  })
  it('entering the same result as the other player settles a dispute', async () => {
    const s = make()
    const m = s.get('friday')!.matches.find((x) => x.status === 'disputed')!
    const theirs = m.reporterId === YOU_ID ? { winnerId: m.claimWinnerId!, score: m.claimScore! } : { winnerId: m.winnerId, score: m.score }
    await s.enterResult('friday', m.id, theirs)
    expect(s.get('friday')!.matches.find((x) => x.id === m.id)!.status).toBe('confirmed')
  })
  it('a mod corrects a result (it counts, marked edited) or deletes it; a player can’t edit', async () => {
    const s = make()
    const m = s.get('friday')!.matches.find((x) => x.status === 'disputed')!
    expect(await err(s.editMatch('friday', m.id, { winnerId: m.opponentId, score: m.score }))).toMatch(/organizer, a mod or an admin/)
    const admin = make({ isAdmin: () => true })
    await admin.editMatch('friday', m.id, { winnerId: m.opponentId, score: m.score })
    expect(admin.get('friday')!.matches.find((x) => x.id === m.id)).toMatchObject({ status: 'confirmed', winnerId: m.opponentId, editedBy: YOU_ID })
    await admin.deleteMatch('friday', m.id)
    expect(admin.get('friday')!.matches.find((x) => x.id === m.id)).toBeUndefined()
  })
  it('a made-up opponent confirms your result after a short delay', async () => {
    vi.useFakeTimers()
    const s = make({ confirmDelayMs: 2000, now: () => NOW_MS + 30 * 60_000 })
    const opp = s.get('office')!.players.find((p) => !p.you && p.status === 'active')!
    await s.reportMatch('office', { opponentId: opp.id, winnerId: YOU_ID, score: '1-0' })
    const mine = () => s.get('office')!.matches.find((m) => m.reporterId === YOU_ID && m.opponentId === opp.id && Date.parse(m.reportedAt) === NOW_MS + 30 * 60_000)!
    expect(mine().status).toBe('pending')
    vi.advanceTimersByTime(2000)
    expect(mine().status).toBe('confirmed')
  })
  it('with no delay (tests) it is confirmed at once', async () => {
    const s = make()
    const opp = s.get('office')!.players.find((p) => !p.you && p.status === 'active')!
    const wins = s.player('office', YOU_ID)!.wins
    await s.reportMatch('office', { opponentId: opp.id, winnerId: YOU_ID, score: '1-0' })
    expect(s.player('office', YOU_ID)!.wins).toBe(wins + 1)
  })
  it('checks the score per best-of, the players, the season, the weekly limit and the log rule', async () => {
    const s = make()
    const fnl = s.get('friday')!
    const opp = fnl.players.find((p) => !p.you && p.status === 'active' && !fnl.matches.some((m) => [m.reporterId, m.opponentId].includes(p.id) && [m.reporterId, m.opponentId].includes(YOU_ID)))!
    expect(fnl.bestOf).toBe(3)
    expect(await err(s.reportMatch('friday', { opponentId: opp.id, winnerId: YOU_ID, score: '1-0' }))).toBe('Pick a best-of-3 score: 2-0 or 2-1.')
    expect(await err(s.reportMatch('friday', { opponentId: YOU_ID, winnerId: YOU_ID, score: '2-0' }))).toMatch(/another player/)
    expect(await err(s.reportMatch('friday', { opponentId: opp.id, winnerId: YOU_ID, score: '2-0', arenaMatchId: 'a1', playedAt: 'yesterday' }))).toBe('That match’s time can’t be read.')
    expect(await err(s.reportMatch('friday', { opponentId: opp.id, winnerId: YOU_ID, score: '2-0', arenaMatchId: 'a1', playedAt: new Date(NOW_MS + 5 * 60_000).toISOString() }))).toBe('That match’s time can’t be read.')
    expect(await err(s.reportMatch('friday', { opponentId: opp.id, winnerId: 'nobody', score: '2-0' }))).toMatch(/one of the two players/)
    await s.reportMatch('friday', { opponentId: opp.id, winnerId: YOU_ID, score: '2-1' })
    await s.reportMatch('friday', { opponentId: opp.id, winnerId: opp.id, score: '2-0' })
    // Friday Night League: at most 2 against the same opponent a week.
    expect(await err(s.reportMatch('friday', { opponentId: opp.id, winnerId: YOU_ID, score: '2-0' }))).toBe('You’ve played this opponent 2 times this week, the ladder’s limit.')
    expect(await err(s.reportMatch('summer', { opponentId: s.get('summer')!.players.find((p) => !p.you)!.id, winnerId: YOU_ID, score: '1-0' }))).toMatch(/isn’t taking results/)
    const data = structuredClone(FIXTURE_LADDERS)
    data.find((l) => l.id === 'office')!.requireLog = true
    const logged = make({}, data)
    const o2 = logged.get('office')!.players.find((p) => !p.you && p.status === 'active')!
    expect(await err(logged.reportMatch('office', { opponentId: o2.id, winnerId: YOU_ID, score: '1-0' }))).toBe('Pick the match from your Arena log (this ladder requires it).')
    await logged.reportMatch('office', { opponentId: o2.id, winnerId: YOU_ID, score: '1-0', arenaMatchId: 'arena-1', playedAt: new Date(NOW_MS - 3_600_000).toISOString() })
  })
  it('ready to play lasts an hour and switches off', async () => {
    const s = make()
    await s.setReady('friday', true)
    expect(s.player('friday', YOU_ID)!.readyUntil).toBe(new Date(NOW_MS + 3_600_000).toISOString())
    await s.setReady('friday', false)
    expect(s.player('friday', YOU_ID)!.readyUntil).toBeUndefined()
  })
})

describe('saving', () => {
  it('a reload keeps the state; reset clears the saved copy', async () => {
    const store = memoryStore()
    const a = make({ store })
    await a.setLocked('office', true)
    const id = await a.create({ name: 'Kept' })
    expect(store.m.has(LADDERS_KEY)).toBe(true)
    const b = make({ store })
    expect(b.get('office')!.locked).toBe(true)
    expect(b.get(id)!.name).toBe('Kept')
    // New ids don't collide with the saved ones.
    const id2 = await make({ store, isAdmin: () => true }).create({ name: 'Next' })
    expect(id2).not.toBe(id)
    b.reset()
    expect(store.m.has(LADDERS_KEY)).toBe(false)
    expect(b.get('office')!.locked).toBe(false)
    expect(make({ store }).get(id)).toBeUndefined()
  })
  it('a pending result against a made-up opponent still confirms itself after a reload', async () => {
    vi.useFakeTimers()
    const store = memoryStore()
    const a = make({ store, confirmDelayMs: 60_000 })
    const opp = a.get('office')!.players.find((p) => !p.you && p.status === 'active')!
    await a.reportMatch('office', { opponentId: opp.id, winnerId: YOU_ID, score: '1-0' })
    const id = a.get('office')!.matches.at(-1)!.id
    const b = make({ store, confirmDelayMs: 2000 })
    expect(b.get('office')!.matches.find((m) => m.id === id)!.status).toBe('pending')
    vi.advanceTimersByTime(2000)
    expect(b.get('office')!.matches.find((m) => m.id === id)!.status).toBe('confirmed')
    // The demo's pending result against you is yours to decide: never auto-confirmed.
    expect(b.get('friday')!.matches.find((m) => m.id === 'friday-pending')!.status).toBe('pending')
    a.reset()
  })
  it('a copy with broken players or matches falls back to the fixtures', () => {
    const store = memoryStore()
    const good = () => structuredClone(FIXTURE_LADDERS)
    const bad: LadderRecord[][] = []
    let x = good(); (x[0].players[0] as unknown as Record<string, unknown>).joinedAt = 'not a date'; bad.push(x)
    x = good(); (x[0].matches[0] as unknown as Record<string, unknown>).status = 'won'; bad.push(x)
    x = good(); (x[1] as unknown as Record<string, unknown>).scoring = 'chess'; bad.push(x)
    x = good(); (x[1] as unknown as Record<string, unknown>).latePenaltyPct = Number.NaN; bad.push(x)
    x = good(); (x[0].players as unknown[]).push(null); bad.push(x)
    for (const ladders of bad) {
      store.setItem(LADDERS_KEY, JSON.stringify({ v: 1, seq: 9, ladders }))
      const s = make({ store })
      expect(s.list().map((l) => l.id)).toEqual(FIXTURE_LADDERS.map((l) => l.id))
      expect(s.get('friday')!.players.every((p) => Number.isFinite(p.rating))).toBe(true)
    }
  })
  it('an unreadable or old-version copy falls back to the fixtures', () => {
    const store = memoryStore()
    store.setItem(LADDERS_KEY, '{nope')
    expect(make({ store }).list()).toHaveLength(FIXTURE_LADDERS.length)
    store.setItem(LADDERS_KEY, JSON.stringify({ v: 0, ladders: [] }))
    expect(make({ store }).list()).toHaveLength(FIXTURE_LADDERS.length)
    store.setItem(LADDERS_KEY, JSON.stringify({ v: 1, seq: 3, ladders: [{ id: 'x', name: 'Broken' }] }))
    expect(make({ store }).list()).toHaveLength(FIXTURE_LADDERS.length)
  })
  it('blocked storage: fixtures, and changes still work for the visit', async () => {
    const boom = () => { throw new Error('denied') }
    const s = make({ store: { getItem: boom, setItem: boom, removeItem: boom } })
    expect(s.list()).toHaveLength(FIXTURE_LADDERS.length)
    await s.setLocked('office', true)
    expect(s.get('office')!.locked).toBe(true)
    expect(() => s.reset()).not.toThrow()
  })
  it('notifies subscribers on changes', async () => {
    const s = make()
    const fn = vi.fn()
    const off = s.subscribe(fn)
    await s.setLocked('office', true)
    expect(fn).toHaveBeenCalledTimes(1)
    off()
    await s.setLocked('office', false)
    expect(fn).toHaveBeenCalledTimes(1)
  })
})
