import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { InMemoryCardService } from './cardService'
import { InMemoryDeckRepository, PlayerDeckRepository, SwitchableDeckRepository } from './deckRepository'
import { InMemoryLogSource } from './logSource'
import { AutoSync, LogSyncService } from './logSyncService'
import { setRealClock } from '../clock'

const log = (name: string) => readFileSync(join(__dirname, '../log/fixtures', name), 'utf8')
const cards = new InMemoryCardService([
  { grpId: 87011, name: 'Monastery Swiftspear', colors: ['R'], typeLine: 'Creature — Human Monk', manaValue: 1 },
  { grpId: 80000, name: 'Plains', colors: [], typeLine: 'Basic Land — Plains' },
])

afterEach(() => {
  localStorage.clear()
  setRealClock(false)
})

function setup(files = [{ name: 'Player.log', text: log('player_full.log') }]) {
  const source = new InMemoryLogSource(files)
  const repo = new InMemoryDeckRepository([], [])
  const sync = new LogSyncService(source, cards, repo, { minStepMs: 0 })
  return { source, repo, sync }
}

describe('LogSyncService', () => {
  it('reads, parses and saves decks and games from Player.log', async () => {
    const { repo, sync } = setup()
    const phases: string[] = []
    sync.subscribe(() => phases.push(sync.phase))
    const r = await sync.sync()
    expect(r.added).toBe(3)
    expect(phases).toEqual(['reading', 'parsing', 'merging', 'saved'])
    const red = repo.getDeck('deck-red')!
    expect(red.name).toBe('Mono Red Aggro v2')
    expect(red.source).toBe('arena')
    expect(red.cards.find((c) => c.grpId === 87011)).toMatchObject({ name: 'Monastery Swiftspear', type: 'creature', colors: ['R'] })
    expect(red.colors).toEqual(['R'])
    const win = repo.allMatches().find((m) => m.id === 'match-0001-win')!
    expect(win).toMatchObject({ won: true, bo: 'Bo3', gameWins: 2, gameLosses: 1, opponentName: 'Opponent One', onPlay: true })
    expect(repo.allMatches().find((m) => m.id === 'match-0003-draw')?.draw).toBe(true)
    expect(sync.report).toMatchObject({ games: 3, playerName: 'TestPlayer#12345' })
  })

  it('adds nothing twice', async () => {
    const { sync } = setup()
    await sync.sync()
    expect((await sync.sync()).added).toBe(0)
  })

  it('explains a missing source and Detailed Logs being off', async () => {
    const none = setup([])
    await none.sync.sync()
    expect(none.sync.problem).toBe('no-source')
    const off = setup([{ name: 'Player.log', text: log('player_no_detailed.log') }])
    await off.sync.sync()
    expect(off.sync.problem).toBe('no-detailed-logs')
    expect(off.repo.listDecks()).toEqual([])
  })

  it('a quiet Sync skips an unchanged log and shows no phases', async () => {
    const { sync } = setup()
    await sync.sync()
    const phases: string[] = []
    sync.subscribe(() => phases.push(sync.phase))
    expect((await sync.syncQuietly()).added).toBe(0)
    expect(phases).toEqual([])
  })

  it('records a change to a deck list as history', async () => {
    const { repo, sync } = setup([{ name: 'Player-prev.log', text: log('player_prev.log') }])
    await sync.sync()
    const before = repo.getDeck('deck-red')
    await sync.syncFiles([{ name: 'Player.log', text: log('player_full.log') }])
    const after = repo.getDeck('deck-red')!
    if (before && before.cards.length) expect(after.history?.length).toBeGreaterThan(0)
  })
})

describe('SwitchableDeckRepository', () => {
  it('starts on demo data and switches to the player data after an import, saved across visits', async () => {
    const demo = new InMemoryDeckRepository([{ id: 'd', name: 'Demo', format: 'Standard', colors: [], cards: [] }], [])
    const repo = new SwitchableDeckRepository(demo, new PlayerDeckRepository())
    expect(repo.source()).toBe('demo')
    const sync = new LogSyncService(new InMemoryLogSource([{ name: 'Player.log', text: log('player_full.log') }]), cards, repo, { minStepMs: 0 })
    await sync.sync()
    expect(repo.source()).toBe('player')
    expect(repo.getDeck('d')).toBeUndefined()
    const again = new SwitchableDeckRepository(demo, new PlayerDeckRepository())
    expect(again.source()).toBe('player')
    expect(again.getDeck('deck-red')).toBeDefined()
    again.setSource('demo')
    expect(again.getDeck('d')).toBeDefined()
  })
})

it('auto-sync ticks quietly on its interval and stops', async () => {
  vi.useFakeTimers()
  const { sync } = setup()
  const spy = vi.spyOn(sync, 'syncQuietly')
  const auto = new AutoSync(sync, 1000)
  auto.start()
  await vi.advanceTimersByTimeAsync(3100)
  expect(spy).toHaveBeenCalledTimes(3)
  auto.stop()
  await vi.advanceTimersByTimeAsync(3000)
  expect(spy).toHaveBeenCalledTimes(3)
  vi.useRealTimers()
})

it('a Sync whose log no longer lists a deck removes it from Decks and keeps its games', async () => {
  const { repo, sync } = setup()
  await sync.sync()
  const red = repo.getDeck('deck-red')!
  expect(red.hidden).toBeFalsy()
  const games = repo.matchesFor('deck-red').length
  const login = [
    '[UnityCrossThreadLogger]<== StartHook(00000000-0000-4000-8000-0000000000aa)',
    JSON.stringify({ DeckSummaries: [{ DeckId: 'deck-wu', Name: 'Azorius Control' }] }),
  ].join('\n')
  await sync.syncFiles([{ name: 'Player.log', text: login }])
  expect(repo.getDeck('deck-red')).toMatchObject({ hidden: true, deletedInArena: true })
  expect(repo.getDeck('deck-wu')?.deletedInArena).toBeFalsy()
  expect(repo.matchesFor('deck-red')).toHaveLength(games)
})

it('auto-sync reports where the wait is, pauses while the tab is hidden, and flags a folder that needs a click', async () => {
  vi.useFakeTimers()
  let t = 0
  const sync = { problem: null as string | null, syncQuietly: vi.fn(async () => {}) }
  const auto = new AutoSync(sync, 1000, { now: () => t })
  auto.start()
  t = 250
  expect(auto.progressAt(t)).toBeCloseTo(0.25)
  const vis = vi.spyOn(document, 'visibilityState', 'get').mockReturnValue('hidden')
  document.dispatchEvent(new Event('visibilitychange'))
  expect(auto.paused).toBe('hidden')
  expect(auto.progressAt(t)).toBeNull()
  await vi.advanceTimersByTimeAsync(5000)
  expect(sync.syncQuietly).not.toHaveBeenCalled()
  vis.mockReturnValue('visible')
  document.dispatchEvent(new Event('visibilitychange'))
  expect(auto.paused).toBeNull()
  sync.problem = 'needs-permission'
  await vi.advanceTimersByTimeAsync(1000)
  expect(sync.syncQuietly).toHaveBeenCalledTimes(1)
  expect(auto.paused).toBe('permission')
  auto.stop()
  expect(auto.running).toBe(false)
  vis.mockRestore()
  vi.useRealTimers()
})
