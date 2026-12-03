import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { InMemoryCardService, type CardService } from './cardService'
import { InMemoryDeckRepository, PlayerDeckRepository, SwitchableDeckRepository } from './deckRepository'
import { InMemoryLogSource, type ReadResult } from './logSource'
import { AutoSync, LogSyncService } from './logSyncService'
import { runAutoSync } from './autoSync'
import { setRealClock } from '../clock'
import { logFingerprint, logFingerprints, rawLogKey } from '../log/fingerprint'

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

  it('passes on what it read as log fingerprints, keyed as the live app keys logs', async () => {
    const source = new InMemoryLogSource([{ name: 'Player.log', text: log('player_full.log') }])
    const repo = new InMemoryDeckRepository([], [])
    const sync = new LogSyncService(source, cards, repo, { minStepMs: 0, fingerprints: logFingerprints })
    const spy = vi.spyOn(repo, 'importData')
    await sync.sync()
    const meta = spy.mock.calls[0][0].sync!
    const text = log('player_full.log')
    expect(meta.fingerprints).toEqual({ [rawLogKey('Player.log', text)]: await logFingerprint(text) })
  })

  it('says when it read new log lines (activity, for the day-idle sign-out); nothing when there was nothing to read', async () => {
    let seen = 0
    const source = new InMemoryLogSource([{ name: 'Player.log', text: log('player_full.log') }])
    const sync = new LogSyncService(source, cards, new InMemoryDeckRepository([], []), { minStepMs: 0, onNewLog: () => seen++ })
    await sync.sync()
    expect(seen).toBe(1)
    const none = new LogSyncService(new InMemoryLogSource([]), cards, new InMemoryDeckRepository([], []), { minStepMs: 0, onNewLog: () => seen++ })
    await none.sync()
    expect(seen).toBe(1)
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

describe('a Sync that cannot read the log', () => {
  /** A source whose every read answers `result`. */
  const sourceThat = (result: () => ReadResult | Promise<ReadResult>) => {
    const source = new InMemoryLogSource([{ name: 'Player.log', text: log('player_full.log') }])
    source.read = async () => result()
    return source
  }
  const syncOn = (source: InMemoryLogSource, c: CardService = cards) => {
    const repo = new InMemoryDeckRepository([], [])
    return { repo, sync: new LogSyncService(source, c, repo, { minStepMs: 0 }) }
  }

  it('a failed read ends the Sync with the reason and saves nothing', async () => {
    const { repo, sync } = syncOn(sourceThat(() => ({ kind: 'failed', message: 'The file is locked.' })))
    const phases: string[] = []
    sync.subscribe(() => phases.push(sync.phase))
    expect(await sync.sync()).toEqual({ added: 0 })
    expect(sync.problem).toBe('failed')
    expect(sync.problemDetail).toBe('The file is locked.')
    expect(phases).toEqual(['reading', 'idle']) // never left on "Reading Player.log"
    expect(sync.lastSyncedAt).toBeNull()
    expect(repo.allMatches()).toEqual([])
  })

  it('an error while parsing or saving is a failed Sync, not a rejected one', async () => {
    const broken = new InMemoryCardService()
    const resolve = broken.resolve.bind(broken)
    broken.resolve = async () => {
      throw new Error('card list unreadable')
    }
    const { sync } = syncOn(new InMemoryLogSource([{ name: 'Player.log', text: log('player_full.log') }]), broken)
    await expect(sync.sync()).resolves.toEqual({ added: 0 })
    expect(sync.problem).toBe('failed')
    expect(sync.problemDetail).toBe('card list unreadable')
    expect(sync.phase).toBe('idle')
    // The next Sync starts fresh.
    broken.resolve = resolve
    expect((await sync.sync()).added).toBe(3)
    expect(sync.problem).toBeNull()
  })

  it('a stuck folder and a folder without Player.log are named, on a quiet Sync too', async () => {
    for (const kind of ['stuck', 'no-log'] as const) {
      const { sync } = syncOn(sourceThat(() => ({ kind })))
      const seen = vi.fn()
      sync.subscribe(seen)
      await sync.syncQuietly()
      expect(sync.problem).toBe(kind)
      expect(seen).toHaveBeenCalled()
      await sync.sync()
      expect(sync.problem).toBe(kind)
      expect(sync.phase).toBe('idle')
    }
  })

  it('a press of Sync during a quiet sync waits for it, then runs a real one', async () => {
    const source = new InMemoryLogSource([{ name: 'Player.log', text: log('player_full.log') }])
    const reads: (boolean | undefined)[] = []
    let release = () => {}
    const gate = new Promise<void>((r) => (release = r))
    const read = source.read.bind(source)
    source.read = async (opts = {}) => {
      reads.push(opts.quiet)
      if (reads.length === 1) await gate
      return read(opts)
    }
    const { sync } = syncOn(source)
    const quiet = sync.syncQuietly()
    const pressed = sync.sync()
    expect(sync.phase).toBe('reading') // the press shows at once
    expect(sync.sync()).toBe(pressed) // a second press joins the first
    release()
    await quiet
    await pressed
    expect(reads).toEqual([true, false])
    expect(sync.phase).toBe('saved')
  })

  it('after a Sync that broke while saving, the next quiet Sync reads the same log again', async () => {
    const broken = new InMemoryCardService()
    const resolve = broken.resolve.bind(broken)
    broken.resolve = async () => {
      throw new Error('card list unreadable')
    }
    const { repo, sync } = syncOn(new InMemoryLogSource([{ name: 'Player.log', text: log('player_full.log') }]), broken)
    await sync.syncQuietly()
    expect(sync.problem).toBe('failed')
    // Still broken: the warning stays.
    await sync.syncQuietly()
    expect(sync.problem).toBe('failed')
    broken.resolve = resolve
    expect((await sync.syncQuietly()).added).toBe(3)
    expect(sync.problem).toBeNull()
    expect(repo.allMatches()).toHaveLength(3)
  })

  it('an unchanged log does not clear a failed Sync', async () => {
    let result: ReadResult = { kind: 'failed', message: 'locked' }
    const { sync } = syncOn(sourceThat(() => result))
    await sync.syncQuietly()
    result = { kind: 'unchanged' }
    await sync.syncQuietly()
    expect(sync.problem).toBe('failed')
  })

  it('a folder that answers again clears the problem, even when the log has not changed', async () => {
    let result: ReadResult = { kind: 'stuck' }
    const { sync } = syncOn(sourceThat(() => result))
    await sync.syncQuietly()
    expect(sync.problem).toBe('stuck')
    result = { kind: 'unchanged' }
    const seen = vi.fn()
    sync.subscribe(seen)
    await sync.syncQuietly()
    expect(sync.problem).toBeNull()
    expect(seen).toHaveBeenCalled()
  })
})

describe('auto-sync: on opening the site, and its errors', () => {
  const wired = (opts: { on?: boolean; kind?: 'folder' | 'none' | 'files'; ready?: boolean } = {}) => {
    let on = opts.on ?? true
    let kind = opts.kind ?? 'folder'
    let ready = opts.ready ?? true
    const subs = { settings: new Set<() => void>(), logs: new Set<() => void>() }
    const sub = (set: Set<() => void>) => (fn: () => void) => {
      set.add(fn)
      return () => {
        set.delete(fn)
      }
    }
    const sync = { problem: null as string | null, syncQuietly: vi.fn(async () => {}) }
    const autoSync = new AutoSync(sync, 60_000)
    const matchEndWatch = { start: vi.fn(), stop: vi.fn() }
    const stop = runAutoSync({
      autoSync,
      matchEndWatch,
      settings: { get: () => ({ autoSync: on }), subscribe: sub(subs.settings) },
      logs: { kind: () => kind, ready: () => ready, subscribe: sub(subs.logs) },
    })
    return {
      sync,
      autoSync,
      matchEndWatch,
      stop,
      setOn: (v: boolean) => {
        on = v
        subs.settings.forEach((f) => f())
      },
      folderLoaded: (k: 'folder' | 'none') => {
        kind = k
        ready = true
        subs.logs.forEach((f) => f())
      },
    }
  }
  afterEach(() => {
    vi.useRealTimers()
  })

  it('syncs once, quietly, as soon as the site opens with a folder connected and auto-sync on', async () => {
    vi.useFakeTimers()
    const w = wired()
    await vi.advanceTimersByTimeAsync(0)
    expect(w.sync.syncQuietly).toHaveBeenCalledTimes(1)
    expect(w.matchEndWatch.start).toHaveBeenCalled()
    // Then the usual wait.
    expect(w.autoSync.cycleStart).not.toBeNull()
    await vi.advanceTimersByTimeAsync(60_000)
    expect(w.sync.syncQuietly).toHaveBeenCalledTimes(2)
    w.stop()
    expect(w.autoSync.running).toBe(false)
  })

  it('waits for the remembered folder to be looked up, then syncs', async () => {
    vi.useFakeTimers()
    const w = wired({ kind: 'none', ready: false })
    await vi.advanceTimersByTimeAsync(0)
    expect(w.sync.syncQuietly).not.toHaveBeenCalled()
    w.folderLoaded('folder')
    await vi.advanceTimersByTimeAsync(0)
    expect(w.sync.syncQuietly).toHaveBeenCalledTimes(1)
    // Later changes to the source are not "opening the site".
    w.folderLoaded('folder')
    await vi.advanceTimersByTimeAsync(0)
    expect(w.sync.syncQuietly).toHaveBeenCalledTimes(1)
    w.stop()
  })

  it('wired a second time (a remount), does not sync on open again', async () => {
    vi.useFakeTimers()
    const sync = { problem: null as string | null, syncQuietly: vi.fn(async () => {}) }
    const autoSync = new AutoSync(sync, 60_000)
    const wiring = {
      autoSync,
      settings: { get: () => ({ autoSync: true }), subscribe: () => () => {} },
      logs: { kind: () => 'folder', ready: () => true, subscribe: () => () => {} },
    }
    runAutoSync(wiring)()
    const stop = runAutoSync(wiring)
    await vi.advanceTimersByTimeAsync(0)
    expect(sync.syncQuietly).toHaveBeenCalledTimes(1)
    expect(autoSync.running).toBe(true)
    stop()
  })

  it('does not sync on open with auto-sync off, or with no folder', async () => {
    vi.useFakeTimers()
    const off = wired({ on: false })
    const none = wired({ kind: 'none' })
    const uploaded = wired({ kind: 'files' })
    await vi.advanceTimersByTimeAsync(0)
    for (const w of [off, none, uploaded]) expect(w.sync.syncQuietly).not.toHaveBeenCalled()
    // Turning it on later starts the wait, not a sync.
    off.setOn(true)
    await vi.advanceTimersByTimeAsync(0)
    expect(off.autoSync.running).toBe(true)
    expect(off.sync.syncQuietly).not.toHaveBeenCalled()
    for (const w of [off, none, uploaded]) w.stop()
  })

  it('opened in a background tab, syncs when the tab is first shown', async () => {
    vi.useFakeTimers()
    const vis = vi.spyOn(document, 'visibilityState', 'get').mockReturnValue('hidden')
    const w = wired()
    await vi.advanceTimersByTimeAsync(0)
    expect(w.sync.syncQuietly).not.toHaveBeenCalled()
    expect(w.autoSync.paused).toBe('hidden')
    vis.mockReturnValue('visible')
    document.dispatchEvent(new Event('visibilitychange'))
    await vi.advanceTimersByTimeAsync(0)
    expect(w.sync.syncQuietly).toHaveBeenCalledTimes(1)
    w.stop()
    vis.mockRestore()
  })

  it('keeps the error of an automatic sync that threw, until one works', async () => {
    vi.useFakeTimers()
    let broken = true
    const sync = {
      problem: null as string | null,
      syncQuietly: vi.fn(async () => {
        if (broken) throw new Error('disk on fire')
      }),
    }
    const auto = new AutoSync(sync, 1000)
    const seen = vi.fn()
    auto.subscribe(seen)
    auto.start()
    expect(auto.lastError).toBeNull()
    await vi.advanceTimersByTimeAsync(1000)
    expect(auto.lastError).toBe('disk on fire')
    expect(seen).toHaveBeenCalled()
    expect(auto.cycleStart).not.toBeNull() // still waiting for the next try
    broken = false
    await vi.advanceTimersByTimeAsync(1000)
    expect(auto.lastError).toBeNull()
    auto.stop()
  })
})
