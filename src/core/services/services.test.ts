import { describe, expect, it } from 'vitest'
import { NOW } from '../clock'
import { FIXTURE_DECKS, FIXTURE_MATCHES, SYNC_NEW_MATCHES } from '../fixtures'
import { createFakeServices } from './appServices'
import { FakeCoachService } from './coachService'
import { InMemoryDeckRepository } from './deckRepository'
import { FakeSyncService, type SyncPhase } from './syncService'

const repo = () => new InMemoryDeckRepository(FIXTURE_DECKS, FIXTURE_MATCHES)

describe('InMemoryDeckRepository', () => {
  it('returns undefined for an unknown deck', () => expect(repo().getDeck('nope')).toBeUndefined())
  it('filters matches by deck', () => {
    const r = repo()
    expect(r.matchesFor('ember-rush').every((m) => m.deckId === 'ember-rush')).toBe(true)
  })
  it('notifies subscribers when matches are added', () => {
    const r = repo()
    let calls = 0
    const off = r.subscribe(() => calls++)
    r.addMatches(SYNC_NEW_MATCHES)
    off()
    r.addMatches([])
    expect(calls).toBe(1)
  })
})

describe('FakeSyncService', () => {
  it('goes through every phase in order and ends saved', async () => {
    const s = new FakeSyncService(repo(), SYNC_NEW_MATCHES, { stepMs: 0 })
    const seen: SyncPhase[] = []
    s.subscribe(() => seen.push(s.phase))
    await s.sync()
    expect(seen).toEqual(['reading', 'parsing', 'merging', 'saved'])
    expect(s.lastSyncedAt).toBe(NOW) // the Lab's fixed clock, never the machine's
  })
  it('adds the 6 new matches once, even when pressed twice at once', async () => {
    const r = repo()
    const before = r.allMatches().length
    const s = new FakeSyncService(r, SYNC_NEW_MATCHES, { stepMs: 0 })
    const a = s.sync()
    const b = s.sync()
    expect(b).toBe(a)
    expect((await a).added).toBe(6)
    expect(r.allMatches().length).toBe(before + 6)
  })
  it('a second sync finds nothing new', async () => {
    const s = new FakeSyncService(repo(), SYNC_NEW_MATCHES, { stepMs: 0 })
    await s.sync()
    expect((await s.sync()).added).toBe(0)
  })
})

describe('FakeCoachService', () => {
  const coach = new FakeCoachService(repo(), { delayMs: 0 })
  it('answers without a deck, starting with a capital', async () => {
    const a = await coach.ask('How many lands should I run?', null)
    expect(a.length).toBeGreaterThan(10)
    expect(a[0]).toBe(a[0].toUpperCase())
  })
  it('answers mulligan questions about mulligans', async () => {
    expect((await coach.ask('When should I mulligan?', null)).toLowerCase()).toContain('mulligan')
  })
  it('names the deck when one is given', async () => {
    expect(await coach.ask('How is this deck doing?', 'ember-rush')).toContain('Ember Rush')
  })
})

describe('createFakeServices', () => {
  it('wires every service', () => {
    const s = createFakeServices({ stepMs: 0, delayMs: 0 })
    expect(s.decks.listDecks()).toHaveLength(14)
    expect(s.sync.phase).toBe('idle')
  })
})
