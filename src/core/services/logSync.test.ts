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
  sync.problem = 'needs-permission'
  document.dispatchEvent(new Event('visibilitychange'))
  // Coming back (from Arena) syncs at once, without waiting out the interval.
  await vi.advanceTimersByTimeAsync(0)
  expect(sync.syncQuietly).toHaveBeenCalledTimes(1)
  expect(auto.paused).toBe('permission')
  await vi.advanceTimersByTimeAsync(1000)
  expect(sync.syncQuietly).toHaveBeenCalledTimes(2)
  auto.stop()
  expect(auto.running).toBe(false)
  vis.mockRestore()
  vi.useRealTimers()
})

describe('turn-by-turn games', () => {
  const greCards = new InMemoryCardService([
    { grpId: 66515, name: 'Forest', colors: [], typeLine: 'Basic Land — Forest' },
    { grpId: 66531, name: 'Swamp', colors: [], typeLine: 'Basic Land — Swamp' },
    { grpId: 67440, name: 'Test Bear', colors: ['G'], typeLine: 'Creature — Bear', manaValue: 2 },
    { grpId: 58173, name: 'Rival Knight', colors: ['W'], typeLine: 'Creature — Knight', manaValue: 2 },
  ])
  it('saves one game record per game, each with its replay, and upgrades a match saved without detail', async () => {
    const { MemoryReplayStore } = await import('./replayStore')
    const replays = new MemoryReplayStore()
    const repo = new InMemoryDeckRepository([], [])
    // A match saved by an older build: one record, no detail, id = match id.
    const bo3 = '11111111-aaaa-bbbb-cccc-000000000001'
    // The synthetic log has the games but not the room's "match completed" event real logs end a match with.
    const done = JSON.stringify({ matchGameRoomStateChangedEvent: { gameRoomInfo: {
      gameRoomConfig: { matchId: bo3, reservedPlayers: [{ systemSeatId: 1, teamId: 1, playerName: 'Tester#12345', eventId: 'Traditional_Ladder' }, { systemSeatId: 2, teamId: 2, playerName: 'Rival#999', eventId: 'Traditional_Ladder' }] },
      stateType: 'MatchGameRoomStateType_MatchCompleted',
      finalMatchResult: { matchId: bo3, resultList: [{ scope: 'MatchScope_Game', winningTeamId: 2 }, { scope: 'MatchScope_Game', winningTeamId: 2 }, { scope: 'MatchScope_Match', winningTeamId: 2 }] },
    } } })
    const text = `[UnityCrossThreadLogger]1/1/2026 12:59:00 PM\n${JSON.stringify({ authenticateResponse: { clientId: 'tester', screenName: 'Tester#12345' } })}\n` + log('player_gre.log') + `\n[UnityCrossThreadLogger]1/1/2026 2:00:00 PM\n${done}\n`
    const sync = new LogSyncService(new InMemoryLogSource([{ name: 'Player.log', text }]), greCards, repo, { minStepMs: 0, replays })
    repo.addMatches([{ id: bo3, matchId: bo3, deckId: 'deck-Golgari Test', playedAt: '2026-01-01T13:00:00Z', won: false, opponentColors: [], onPlay: true, turns: 0 }])
    await sync.sync()
    const games = repo.getMatch(bo3)
    expect(games.map((g) => g.id)).toEqual([bo3, `${bo3}-g2`])
    expect(games[0]).toMatchObject({ gameNo: 1, turns: 6, keptCards: 7, landsInOpener: 4, onPlay: true, won: false })
    expect(games[0].timeline!.life).toHaveLength(6)
    expect(games[0].landsByTurn).toHaveLength(6)
    expect(games[0].opponentColors).toContain('W')
    // The opponent's nonland cards by name (lands left out): what names their deck's archetype.
    expect(games[0].opponentCards).toContain('Rival Knight')
    expect(games[0].opponentCards).not.toContain('Forest')
    expect(games[1]).toMatchObject({ gameNo: 2, postBoard: true, keptCards: 6, onPlay: false })
    expect(repo.allMatches().filter((m) => m.matchId === bo3)).toHaveLength(2)
    const r = await replays.get(`${bo3}-g2`)
    expect(r?.gameNumber).toBe(2)
    expect(r?.turns.length).toBe(13)
  })
})

describe('Detailed Logs check', () => {
  it('reads Arena’s own line at the top of the log and remembers it', async () => {
    const off = setup([{ name: 'Player-prev.log', text: log('player_full.log') }, { name: 'Player.log', text: 'DETAILED LOGS: DISABLED\n[UnityCrossThreadLogger]nothing else\n' }])
    await off.sync.sync()
    // Last session's games still import; the newest log says it's off now.
    expect(off.repo.allMatches().length).toBeGreaterThan(0)
    expect(off.sync.detailedLogs).toBe('off')
    expect(localStorage.getItem('acl-detailed-logs')).toBe('off')
    const on = setup([{ name: 'Player.log', text: `DETAILED LOGS: ENABLED\n${log('player_full.log')}` }])
    await on.sync.sync()
    expect(on.sync.detailedLogs).toBe('on')
  })
  it('a log with no game data at all counts as off', async () => {
    const s = setup([{ name: 'Player.log', text: log('player_no_detailed.log') }])
    await s.sync.sync()
    expect(s.sync.problem).toBe('no-detailed-logs')
    expect(s.sync.detailedLogs).toBe('off')
  })
})

describe('a game ended by concession', () => {
  it('keeps its replay, takes the result from the match, and counts turns as Arena does', async () => {
    const { MemoryReplayStore } = await import('./replayStore')
    const bo3 = '11111111-aaaa-bbbb-cccc-000000000001'
    // Game 1 of the fixture without its game-over state: the room's result is the only record (a concession).
    const lines = log('player_gre.log').split('\n')
    const cut = lines.findIndex((l) => l.includes('GameStage_GameOver') && l.includes('"gameNumber": 1'))
    const g1 = lines.slice(0, cut)
    const done = JSON.stringify({ matchGameRoomStateChangedEvent: { gameRoomInfo: {
      gameRoomConfig: { matchId: bo3, reservedPlayers: [{ systemSeatId: 1, teamId: 1, playerName: 'Tester#12345', eventId: 'Traditional_Ladder' }, { systemSeatId: 2, teamId: 2, playerName: 'Rival#999', eventId: 'Traditional_Ladder' }] },
      stateType: 'MatchGameRoomStateType_MatchCompleted',
      finalMatchResult: { matchId: bo3, resultList: [{ scope: 'MatchScope_Game', winningTeamId: 1, reason: 'ResultReason_Concede' }, { scope: 'MatchScope_Match', winningTeamId: 1 }] },
    } } })
    const text = `[UnityCrossThreadLogger]1/1/2026 12:59:00 PM\n${JSON.stringify({ authenticateResponse: { clientId: 'tester', screenName: 'Tester#12345' } })}\n${g1.join('\n')}\n[UnityCrossThreadLogger]1/1/2026 2:00:00 PM\n${done}\n`
    const repo = new InMemoryDeckRepository([], [])
    const replays = new MemoryReplayStore()
    await new LogSyncService(new InMemoryLogSource([{ name: 'Player.log', text }]), cards, repo, { minStepMs: 0, replays }).sync()
    const [g] = repo.getMatch(bo3)
    expect(g).toMatchObject({ won: true, endReason: 'Concede', gameTurns: 12 })
    expect(g.turns).toBeGreaterThan(0)
    expect((await replays.get(bo3))?.result).toEqual({ won: true, reason: 'Concede' })
    const { gameLine } = await import('../analysis/matchReport')
    expect(gameLine(g)).toMatch(/^Won on the play on turn 6 \(they conceded\)/) // Arena's turn 12, counted in pairs
  })
  it('a game without detail never says "0 turns"', async () => {
    const { gameLine } = await import('../analysis/matchReport')
    expect(gameLine({ id: 'x', deckId: 'd', playedAt: '', won: true, opponentColors: [], onPlay: true, turns: 0 })).toBe('Won on the play. No turn-by-turn detail for this game.')
  })
})

describe('repairing games an older build saved empty', () => {
  const base = { deckId: 'd', playedAt: '2026-12-01T20:00:00Z', won: true, opponentColors: [], onPlay: true }
  it('a game from the log replaces an empty copy (even one with an empty timeline) and collapses duplicates', () => {
    const empty = { ...base, id: 'm1', matchId: 'm1', turns: 0, timeline: { life: [], board: [], hand: [] } }
    const repo = new InMemoryDeckRepository([], [empty, { ...empty }])
    const full = { ...base, id: 'm1', matchId: 'm1', turns: 2, gameTurns: 4, timeline: { life: [[20, 20], [20, 14]] as [number, number][], board: [[1, 0], [2, 0]] as [number, number][], hand: [[6, 7], [5, 6]] as [number, number][] } }
    expect(repo.importData({ decks: [], matches: [full] })).toBe(0) // not a new game
    expect(repo.allMatches()).toHaveLength(1)
    expect(repo.allMatches()[0]).toMatchObject({ turns: 2, gameTurns: 4 })
  })
  it('never swaps a detailed game for an emptier copy', () => {
    const full = { ...base, id: 'm2', turns: 3, timeline: { life: [[20, 20], [20, 18], [19, 12]] as [number, number][], board: [], hand: [] } }
    const repo = new InMemoryDeckRepository([], [full])
    repo.importData({ decks: [], matches: [{ ...base, id: 'm2', turns: 0 }] })
    expect(repo.allMatches()[0].turns).toBe(3)
  })
})
