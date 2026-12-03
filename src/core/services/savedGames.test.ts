import { afterEach, describe, expect, it, vi } from 'vitest'
import type { DeckSnapshot, MatchResult } from '../models'
import { InMemoryCardService } from './cardService'
import { PlayerDeckRepository } from './deckRepository'
import { InMemoryLogSource } from './logSource'
import { LogSyncService } from './logSyncService'
import { packGames, unpackGames } from './savedGames'
import { notSavedText, syncWarningShort } from '../syncProblems'
import { parseLog } from '../log/mtgaLogParser'
import { importParsed } from '../log/toLab'
import { LAND, SPELL, auth, completed, connect, expand, game, gameRes, matchRes, playing, setDeck } from '../log/fixtures/logBuilders'

const KEY = 'acl-player-data-v1'
afterEach(() => { localStorage.clear(); vi.restoreAllMocks() })

const LIST: DeckSnapshot = { main: [[1, 24], [2, 4], [3, 4], [4, 4], [5, 4], [6, 4], [7, 4], [8, 4], [9, 4], [10, 4]], side: [[11, 3], [12, 4], [13, 4], [14, 4]] }
const g = (id: string, x: Partial<MatchResult> = {}): MatchResult => ({ id, matchId: id, deckId: 'd', playedAt: '2026-12-01T10:00:00.000Z', won: true, opponentColors: [], turns: 6, drawn: ['Bolt', 'Ogre', 'Elk'], opening: ['Bolt', 'Ogre'], cast: ['Bolt', 'Ogre', 'Bolt'], list: LIST, ...x })

describe('packGames', () => {
  it('stores a deck list once however many matches began with it', () => {
    const p = packGames([g('a'), g('b'), g('c'), g('d', { list: { main: [[1, 60]] } })])
    expect(Object.keys(p.lists)).toHaveLength(2)
    expect(p.matches.every((m) => !('list' in m) && typeof m.listRef === 'string')).toBe(true)
    expect(p.matches[0].listRef).toBe(p.matches[1].listRef)
    expect(p.matches[0].listRef).not.toBe(p.matches[3].listRef)
  })

  it('round-trips list, casts (as a tally: order is not kept) and the opening hand', () => {
    const games = [
      g('a'),
      g('b', { opening: ['Ogre'], cast: ['Commander', 'Elk'] }), // not the first cards drawn; a cast that was never drawn
      g('c', { opening: ['Stranger'], cast: [] }), // not among the cards drawn (shouldn't happen: kept as is)
      g('d', { drawn: undefined, opening: undefined, cast: undefined, list: undefined }),
      g('e', { opening: [], cast: [] }),
    ]
    const back = unpackGames(packGames(games))
    expect(back.map((m) => m.list)).toEqual(games.map((m) => m.list))
    expect(back.map((m) => m.opening)).toEqual(games.map((m) => m.opening))
    expect(back.map((m) => m.cast && [...m.cast].sort())).toEqual(games.map((m) => m.cast && [...m.cast].sort()))
    expect(back[0].cast).toEqual(['Bolt', 'Bolt', 'Ogre'])
    expect(back.map((m) => m.drawn)).toEqual(games.map((m) => m.drawn))
  })

  it('the usual game costs far less saved than its plain JSON', () => {
    // A 75 of 30 different cards, as a constructed deck has.
    const list: DeckSnapshot = { main: Array.from({ length: 22 }, (_, i): [number, number] => [90000 + i, i < 8 ? 4 : 2]), side: Array.from({ length: 8 }, (_, i): [number, number] => [91000 + i, 2]) }
    const games = Array.from({ length: 50 }, (_, i) => g(`m${i}`, { list }))
    const plain = JSON.stringify(games).length
    const packed = JSON.stringify(packGames(games)).length
    expect(packed).toBeLessThan(plain * 0.5)
    // The opening hand is a number (how many of the first cards drawn) and a cast a position in `drawn`.
    expect(packGames([g('a')]).matches[0]).toMatchObject({ openK: 2, castT: [[0, 2], 1] })
  })

  it('two different lists never share a key, even when their hashes collide', () => {
    const p = packGames([g('a'), g('b', { list: { main: [[2, 60]] } })], () => 'same')
    expect(Object.keys(p.lists)).toHaveLength(2)
    const back = unpackGames(p)
    expect(back[1].list).toEqual({ main: [[2, 60]] })
  })
})

describe('the player’s saved data', () => {
  it('is saved compactly and reads back the same', () => {
    const repo = new PlayerDeckRepository()
    repo.importData({ decks: [], matches: [g('a'), g('b')] })
    const saved = JSON.parse(localStorage.getItem(KEY)!)
    expect(Object.keys(saved.lists)).toHaveLength(1)
    expect(saved.matches[0].list).toBeUndefined()
    const again = new PlayerDeckRepository()
    const tallied = (m: MatchResult) => ({ ...m, cast: ['Bolt', 'Bolt', 'Ogre'] })
    expect(again.allMatches()).toEqual([g('a'), g('b')].map(tallied))
    expect(again.allMatches()[0].list).toBe(again.allMatches()[1].list)
  })

  it('records saved with the list inline (the first build of this feature) load, and are rewritten compactly', () => {
    localStorage.setItem(KEY, JSON.stringify({ decks: [], matches: [g('a'), g('b')], ranks: [] }))
    const repo = new PlayerDeckRepository()
    expect(repo.allMatches()).toEqual([g('a'), g('b')])
    const saved = JSON.parse(localStorage.getItem(KEY)!)
    expect(saved.matches[0].list).toBeUndefined()
    expect(Object.keys(saved.lists)).toHaveLength(1)
  })

  it('says when a save did not fit, and that it worked again once it does', () => {
    const repo = new PlayerDeckRepository()
    expect(repo.saveFailed()).toBe(false)
    const set = vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => { throw new DOMException('full', 'QuotaExceededError') })
    repo.importData({ decks: [], matches: [g('a')] })
    expect(repo.saveFailed()).toBe(true)
    set.mockRestore()
    repo.importData({ decks: [], matches: [g('b')] })
    expect(repo.saveFailed()).toBe(false)
  })
})

describe('Sync when the browser’s storage is full', () => {
  const MAIN: [number, number][] = [[LAND, 24], [SPELL, 36]]
  const text = [auth, setDeck('Ladder', 'd1', 'Standard', MAIN), playing('m1', 'Ladder'), connect(expand(MAIN)), ...game({ matchId: 'm1', end: { results: [gameRes(1)] } }), completed('m1', 'Ladder', [gameRes(1), matchRes(1)])].join('\n')
  const setup = () => {
    const repo = new PlayerDeckRepository()
    const sync = new LogSyncService(new InMemoryLogSource([{ name: 'Player.log', text }]), new InMemoryCardService([]), repo, { minStepMs: 0 })
    return { repo, sync }
  }

  it('says how many games could not be saved and does not count the Sync as done', async () => {
    const { repo, sync } = setup()
    const real = Storage.prototype.setItem
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(function (this: Storage, k: string, v: string) {
      if (k === KEY) throw new DOMException('full', 'QuotaExceededError')
      real.call(this, k, v)
    })
    const r = await sync.sync()
    expect(sync.problem).toBe('not-saved')
    expect(sync.problemDetail).toBe('1')
    expect(r.added).toBe(0)
    expect(sync.phase).toBe('idle')
    expect(sync.lastSyncedAt).toBeNull()
    expect(sync.syncedFrom).toBeNull()
    expect(localStorage.getItem('acl-last-sync')).toBeNull()
    // The games still show for this visit.
    expect(repo.allMatches()).toHaveLength(1)
  })

  it('a later Sync that fits clears the problem and counts', async () => {
    const { sync } = setup()
    const spy = vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => { throw new DOMException('full', 'QuotaExceededError') })
    await sync.sync()
    spy.mockRestore()
    await sync.sync()
    expect(sync.problem).toBeNull()
    expect(localStorage.getItem('acl-last-sync')).not.toBeNull()
    expect(JSON.parse(localStorage.getItem(KEY)!).matches).toHaveLength(1)
  })

  it('the read mark is not advanced either: the next automatic sync reads the same log again and saves it', async () => {
    const { sync } = setup()
    const spy = vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => { throw new DOMException('full', 'QuotaExceededError') })
    await sync.syncQuietly()
    expect(sync.problem).toBe('not-saved')
    spy.mockRestore()
    await sync.syncQuietly()
    expect(sync.problem).toBeNull()
    expect(JSON.parse(localStorage.getItem(KEY)!).matches).toHaveLength(1)
  })

  it('real-shaped games (20 matches through the parser and importer, a 75 of 30 cards): bytes per game before and after', () => {
    const main: [number, number][] = [[LAND, 24], ...Array.from({ length: 21 }, (_, i): [number, number] => [70000 + i, i < 15 ? 2 : 1])]
    const side = Array.from({ length: 8 }, (_, i) => [71000 + i, 71000 + i]).flat().slice(0, 15)
    const info = [{ grpId: LAND, name: 'Forest', colors: [], typeLine: 'Basic Land — Forest' }, ...[...main.slice(1).map(([id]) => id), ...new Set(side)].map((grpId, i) => ({ grpId, name: `Card of Average Length ${i}`, colors: ['G' as const], typeLine: 'Creature — Bear', manaValue: 2 }))]
    const parts = [auth, setDeck('Ladder', 'd1', 'Standard', main)]
    for (let i = 0; i < 20; i++) {
      const hand = [LAND, LAND, LAND, 70000 + (i % 21), 70000 + ((i + 5) % 21), 70000 + ((i + 9) % 21), 70000 + ((i + 13) % 21)]
      parts.push(playing(`m${i}`, 'Ladder'), connect(expand(main), side), ...game({ matchId: `m${i}`, hand, turns: 16, end: { results: [gameRes(1)] } }), completed(`m${i}`, 'Ladder', [gameRes(1), matchRes(1)]))
    }
    // The test log has no casts or draws after the opening hand: give each game the casts and draws of an ordinary one.
    const games = importParsed(parseLog(parts.join('\n')), new InMemoryCardService(info)).matches.map((m, i) => {
      const more = Array.from({ length: 6 }, (_, k) => `Card of Average Length ${(i + 2 * k + 1) % 21}`).filter((n) => !m.drawn!.includes(n))
      const drawn = [...m.drawn!, ...more]
      return { ...m, drawn, cast: [...drawn.slice(0, 6), drawn[0]] }
    })
    expect(games).toHaveLength(20)
    const noDetail = games.map(({ list: _l, cast: _c, opening: _o, ...m }) => m)
    const per = (x: unknown) => Math.round(JSON.stringify(x).length / games.length)
    const bytes = { before8a48be6: per(games), now: per(packGames(games)), withoutTheNewFields: per(noDetail) }
    console.info('bytes per game', JSON.stringify(bytes))
    // The new fields cost under 90 bytes a game here, where the inline form cost over 600.
    expect(bytes.now - bytes.withoutTheNewFields).toBeLessThan(90)
    expect(bytes.before8a48be6 - bytes.withoutTheNewFields).toBeGreaterThan(600)
  })
})

describe('what the player is told', () => {
  it('names the games, why, and what to do', () => {
    expect(notSavedText('3')).toBe('Couldn’t save 3 games: this browser’s storage is full. They show until you close or reload this page. Download a backup from Export, free some space (Settings › Delete my data, or clear this site’s other data in your browser), then press Sync again.')
    expect(notSavedText('1')).toContain('Couldn’t save 1 game:')
    expect(notSavedText('0')).toContain('Couldn’t save your latest games:')
    expect(syncWarningShort({ folderState: 'ok', problem: 'not-saved' })).toBe('Storage full: not saved')
  })
})
