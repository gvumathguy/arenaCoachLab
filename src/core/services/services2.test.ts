import { afterEach, describe, expect, it, vi } from 'vitest'
import { FIXTURE_LADDERS, FIXTURE_MATCHES, FIXTURE_RUNS, SYNC_NEW_MATCHES } from '../fixtures'
import { createFakeServices } from './appServices'
import { DEFAULT_SETTINGS, LocalSettingsStore } from './settingsStore'

afterEach(() => { vi.restoreAllMocks(); localStorage.clear() })

describe('deck repository extras', () => {
  it('finds matches, runs, commanders and ranks', () => {
    const { decks } = createFakeServices({ stepMs: 0, delayMs: 0 })
    const bo3 = FIXTURE_MATCHES.find((m) => m.bo === 'Bo3')!
    expect(decks.getMatch(bo3.matchId!).length).toBeGreaterThanOrEqual(2)
    expect(decks.getMatch('nope')).toEqual([])
    expect(decks.listRuns()).toHaveLength(FIXTURE_RUNS.length)
    expect(decks.getRun('run-1')!.wins).toBe(7)
    expect(decks.listCommanders()).toHaveLength(4)
    expect(decks.getCommander('ixa')!.name).toBe('Stormcaller Ixa')
    expect(new Set(decks.ranks().map((r) => r.ladder))).toEqual(new Set(['Constructed', 'Limited']))
  })
  it('reset returns to the fixtures', () => {
    const { decks } = createFakeServices({ stepMs: 0, delayMs: 0 })
    decks.addMatches(SYNC_NEW_MATCHES)
    let calls = 0
    decks.subscribe(() => calls++)
    decks.reset()
    expect(decks.allMatches()).toHaveLength(FIXTURE_MATCHES.length)
    expect(calls).toBe(1)
  })
})

describe('ladders', () => {
  it('keeps and resets notes', () => {
    const { ladders } = createFakeServices()
    const l = FIXTURE_LADDERS[0]
    ladders.setNote(l.id, l.matches[0].id, 'Sided in two extra blockers.')
    expect(ladders.get(l.id)!.matches[0].note).toBe('Sided in two extra blockers.')
    expect(ladders.player(l.id, `${l.id}-you`)!.you).toBe(true)
    expect(ladders.player(l.id, 'nope')).toBeUndefined()
    ladders.reset()
    expect(ladders.get(l.id)!.matches[0].note).toBeUndefined()
  })
})

describe('settings', () => {
  it('persists, survives blocked storage, and resets', () => {
    const a = new LocalSettingsStore()
    a.set({ syncFolder: 'D:/Games/MTGA', theme: 'light' })
    expect(new LocalSettingsStore().get().syncFolder).toBe('D:/Games/MTGA')
    a.reset()
    expect(a.get()).toEqual(DEFAULT_SETTINGS)
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => { throw new Error('denied') })
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => { throw new Error('denied') })
    const b = new LocalSettingsStore()
    expect(b.get()).toEqual(DEFAULT_SETTINGS)
    b.set({ showTutorial: false })
    expect(b.get().showTutorial).toBe(false)
  })
})

describe('brain entries through services', () => {
  it('are available to screens', () => {
    expect(createFakeServices().brain.entries().length).toBeGreaterThanOrEqual(15)
  })
})
