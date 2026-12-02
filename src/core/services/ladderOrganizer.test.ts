import { describe, expect, it } from 'vitest'
import { DAY_MS, NOW_MS } from '../clock'
import { FIXTURE_LADDERS } from '../data/ladders'
import type { LadderRecord } from '../models'
import { InMemoryLadderService, LADDERS_KEY, LadderError, YOU_ID, type LadderServiceOptions } from './ladderService'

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
const iso = (ms: number) => new Date(ms).toISOString()
const LIST = `Deck\n${Array.from({ length: 10 }, (_, i) => `4 Card ${i + 1}`).join('\n')}\n20 Mountain`
/** Someone else's ladder that needs a decklist; `over` changes its settings. */
const needsList = (over: Partial<LadderRecord> = {}): LadderRecord => ({
  ...structuredClone(FIXTURE_LADDERS[0]), id: 'lists', requireDecklist: true, joinBy: null, phases: [],
  players: structuredClone(FIXTURE_LADDERS[0].players).filter((p) => p.id !== YOU_ID), matches: [], ...over,
})

describe('decklist required to enter', () => {
  it('joining needs a decklist that fits the format; it is saved with the entry', async () => {
    const s = make({}, [needsList()])
    expect(await err(s.join('lists'))).toBe('This ladder needs a decklist to enter.')
    expect(await err(s.join('lists', { decklist: 'Deck\n4 Shock' }))).toBe('The deck has 4 cards; Standard decks need at least 60.')
    expect(s.player('lists', YOU_ID)).toBeUndefined()
    await s.join('lists', { decklist: LIST })
    expect(s.player('lists', YOU_ID)?.status).toBe('active')
    expect(s.decklists('lists')).toMatchObject([{ playerId: YOU_ID, format: 'Standard', main: 60, side: 0 }])
  })
  it('the creator of a decklist ladder joins with theirs like everyone, and is in at once even when they approve entries', async () => {
    const s = make({}, [])
    const id = await s.create({ name: 'Lists', requireDecklist: true, decklistsPublic: true, access: 'approve' })
    expect(s.get(id)).toMatchObject({ requireDecklist: true, decklistsPublic: true })
    expect(s.get(id)!.players).toEqual([])
    await s.join(id, { decklist: LIST })
    expect(s.player(id, YOU_ID)?.status).toBe('active')
  })
  it('a ladder without the rule takes no decklist', async () => {
    const s = make()
    expect(await err(s.submitDecklist('office', LIST))).toBe('This ladder doesn’t take decklists.')
    expect(s.decklists('office')).toEqual([])
  })
})

describe('who sees decklists', () => {
  const theirs = { playerId: 'friday-p0', text: LIST, format: 'Standard', main: 60, side: 0, submittedAt: iso(NOW_MS - DAY_MS) }
  it('a player sees only their own; the organizer, a mod and an admin see all; everyone when lists are public', async () => {
    const data = () => [needsList({ decklists: [theirs] })]
    const player = make({}, data())
    await player.join('lists', { decklist: LIST })
    expect(player.decklists('lists').map((d) => d.playerId)).toEqual([YOU_ID])
    expect(make({ isAdmin: () => true }, data()).decklists('lists').map((d) => d.playerId)).toEqual(['friday-p0'])
    expect(make({}, [needsList({ decklists: [theirs], mods: [YOU_ID] })]).decklists('lists')).toHaveLength(1)
    expect(make({}, [needsList({ decklists: [theirs], ownerId: YOU_ID })]).decklists('lists')).toHaveLength(1)
    expect(make({}, [needsList({ decklists: [theirs], decklistsPublic: true })]).decklists('lists')).toHaveLength(1)
  })
  it('screens never get the lists with the ladder itself', () => {
    const s = make({}, [needsList({ decklists: [theirs] })])
    expect(s.get('lists')).not.toHaveProperty('decklists')
  })
})

describe('sending and replacing a decklist', () => {
  it('only a player on the ladder sends one', async () => {
    const s = make({}, [needsList()])
    expect(await err(s.submitDecklist('lists', LIST))).toBe('Join the ladder first.')
  })
  it('replaced freely until play starts, then only for a new phase’s format; never once the season is over', async () => {
    let now = NOW_MS
    const start = NOW_MS + DAY_MS
    const s = make({ now: () => now }, [needsList({
      startsAt: iso(NOW_MS - DAY_MS), joinBy: iso(start), endsAt: iso(NOW_MS + 28 * DAY_MS), phases: [{ format: 'Pioneer', from: iso(NOW_MS + 14 * DAY_MS) }],
    })])
    await s.join('lists', { decklist: LIST })
    await s.submitDecklist('lists', `About\nName Burn\n\n${LIST}`)
    expect(s.decklists('lists')).toMatchObject([{ deckName: 'Burn', format: 'Standard' }])
    now = start + DAY_MS
    expect(await err(s.submitDecklist('lists', LIST))).toBe('Decklists are locked in once play starts.')
    now = NOW_MS + 15 * DAY_MS
    await s.submitDecklist('lists', LIST)
    expect(s.decklists('lists')).toMatchObject([{ format: 'Pioneer' }])
    expect(s.decklists('lists')[0].deckName).toBeUndefined()
    now = NOW_MS + 29 * DAY_MS
    expect(await err(s.submitDecklist('lists', LIST))).toBe('This ladder’s season is over.')
  })
  it('a list that doesn’t fit is refused with what’s wrong; control characters never reach storage', async () => {
    const s = make({}, [needsList({ joinBy: iso(NOW_MS + DAY_MS), endsAt: iso(NOW_MS + 28 * DAY_MS) })])
    await s.join('lists', { decklist: LIST })
    expect(await err(s.submitDecklist('lists', `${LIST}\n5 Shock`))).toBe('More than 4 copies (deck and sideboard together): Shock (5).')
    await s.submitDecklist('lists', `About\nName Bu\u0007rn\n\n${LIST}`)
    expect(s.decklists('lists')[0].deckName).toBe('Burn')
    expect(s.decklists('lists')[0].text).not.toMatch(/\u0007/)
  })
  it('a player’s list goes with them when they leave or are removed', async () => {
    const s = make({}, [needsList()])
    await s.join('lists', { decklist: LIST })
    await s.leave('lists')
    expect(s.decklists('lists')).toEqual([])
    const theirs = { playerId: 'friday-p0', text: LIST, format: 'Standard', main: 60, side: 0, submittedAt: iso(NOW_MS) }
    const o = make({}, [needsList({ ownerId: YOU_ID, decklists: [theirs] })])
    await o.removePlayer('lists', 'friday-p0')
    expect(o.decklists('lists')).toEqual([])
  })
  it('decklists survive a reload; a broken saved list falls back to the demo ladders', async () => {
    const store = memoryStore()
    const s = make({ store }, [needsList()])
    await s.join('lists', { decklist: LIST })
    expect(make({ store }, [needsList()]).decklists('lists')).toHaveLength(1)
    const saved = JSON.parse(store.m.get(LADDERS_KEY)!)
    saved.ladders[0].decklists[0].main = 'sixty'
    store.m.set(LADDERS_KEY, JSON.stringify(saved))
    expect(make({ store }, [needsList()]).decklists('lists')).toEqual([])
  })
})

describe('organizer tools', () => {
  it('a paused ladder takes no results; resuming takes them again', async () => {
    const s = make()
    const opp = s.get('office')!.players.find((p) => !p.you && p.status === 'active')!.id
    await s.setStatus('office', 'paused')
    expect(await err(s.reportMatch('office', { opponentId: opp, winnerId: YOU_ID, score: '1-0' }))).toMatch(/isn’t taking results/)
    await s.setStatus('office', 'active')
    await s.reportMatch('office', { opponentId: opp, winnerId: YOU_ID, score: '1-0' })
    expect(await err(s.setStatus('office', 'gone' as never))).toBe('A ladder is active, paused or ended.')
  })
  it('nobody removes the organizer, not even a mod; the organizer still removes others', async () => {
    const friday = structuredClone(FIXTURE_LADDERS[0])
    friday.mods = [YOU_ID]
    const s = make({}, [friday])
    expect(await err(s.removePlayer('friday', friday.ownerId))).toBe('The organizer can’t be removed.')
    const other = friday.players.find((p) => p.id !== YOU_ID && p.id !== friday.ownerId)!.id
    await s.removePlayer('friday', other)
    expect(s.player('friday', other)).toBeUndefined()
  })
  it('Edit ladder: the name and description are cleaned, the start and the owner never change', async () => {
    const s = make()
    const before = s.get('office')!
    await s.update('office', { name: '  Lunch\u0007 league ', description: 'Bo1\u0000 at noon', requireDecklist: true, ...({ startsAt: iso(0), ownerId: 'x' } as object) })
    expect(s.get('office')).toMatchObject({ name: 'Lunch league', description: 'Bo1 at noon', requireDecklist: true, startsAt: before.startsAt, ownerId: YOU_ID })
  })
  it('a removed player is no longer a mod: they can’t come back and run the ladder', async () => {
    const s = make()
    const p = s.get('office')!.players.find((x) => !x.you && x.status === 'active')!.id
    await s.setMods('office', [p])
    await s.removePlayer('office', p)
    expect(s.get('office')!.mods).toEqual([])
  })
  it('mods are players on the ladder: unknown ids, non-strings and more than 20 are refused', async () => {
    const s = make()
    const p = s.get('office')!.players.find((x) => !x.you && x.status === 'active')!.id
    expect(await err(s.setMods('office', ['stranger']))).toBe('Only players on the ladder can be mods.')
    expect(await err(s.setMods('office', [42 as never]))).toBe('Only players on the ladder can be mods.')
    expect(await err(s.setMods('office', 'nope' as never))).toBe('Only players on the ladder can be mods.')
    expect(await err(s.setMods('office', Array.from({ length: 21 }, () => p)))).toBe('A ladder can have at most 20 mods.')
    await s.setMods('office', [p, p])
    expect(s.get('office')!.mods).toEqual([p])
    // Someone who is already a mod stays one when the list is saved again, on the roster or not.
    const gone = structuredClone(FIXTURE_LADDERS[1])
    gone.mods = ['left-earlier']
    const t = make({}, [gone])
    await t.setMods('office', ['left-earlier', p])
    expect(t.get('office')!.mods).toEqual(['left-earlier', p])
  })
  it('the organizer can’t leave or remove themselves', async () => {
    const s = make()
    expect(await err(s.leave('office'))).toBe('The organizer can’t leave their own ladder. End the season or delete the ladder instead.')
    expect(await err(s.removePlayer('office', YOU_ID))).toBe('The organizer can’t be removed.')
    expect(s.player('office', YOU_ID)).toBeDefined()
  })
  it('a finished ladder is closed to its organizer: no status change, no edit; an admin still can', async () => {
    const s = make()
    await s.setStatus('office', 'ended')
    expect(await err(s.setStatus('office', 'active'))).toBe('This ladder’s season is over.')
    expect(await err(s.update('office', { name: 'Again' }))).toBe('This ladder’s season is over.')
    const admin = make({ isAdmin: () => true })
    await admin.setStatus('summer', 'active')
    await admin.update('summer', { name: 'Summer again' })
    expect(admin.get('summer')).toMatchObject({ status: 'active', name: 'Summer again' })
  })
  it('Edit ladder can’t shrink the ladder below the players already on it', async () => {
    const s = make()
    const n = s.get('office')!.players.filter((p) => p.status === 'active').length
    expect(await err(s.update('office', { maxPlayers: n - 1 }))).toBe(`This ladder already has ${n} players. Remove some first, or keep room for them.`)
    await s.update('office', { maxPlayers: n })
    expect(s.get('office')!.maxPlayers).toBe(n)
  })
  it('the season can’t be set to start after it ends', async () => {
    const s = make()
    const l = s.get('office')!
    expect(await err(s.update('office', { joinBy: iso(Date.parse(l.endsAt) + DAY_MS) }))).toBe('The season must start before it ends.')
    expect(await err(s.update('office', { joinBy: 'soon' }))).toBe('The season must start before it ends.')
  })
  it('a decklist over the size cap is refused whole, never cut short and saved', async () => {
    const s = make({}, [needsList({ joinBy: iso(NOW_MS + DAY_MS), endsAt: iso(NOW_MS + 28 * DAY_MS) })])
    const long = `${LIST}\n${Array.from({ length: 700 }, (_, i) => `1 Filler Card Number ${i}`).join('\n')}`
    expect(long.length).toBeGreaterThan(12_000)
    expect(await err(s.join('lists', { decklist: long }))).toMatch(/^This list is too long: /)
    expect(s.player('lists', YOU_ID)).toBeUndefined()
  })
})
