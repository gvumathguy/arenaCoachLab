import { describe, expect, it } from 'vitest'
import type { Deck, MatchResult } from '../../models'
import type { AppUser } from '../accountService'
import { InMemoryCardService } from '../cardService'
import { PLAYER_DATA_KEY } from '../deckRepository'
import { Listeners } from '../listeners'
import { CloudDeckRepository } from './cloudDeckRepository'
import { MemoryPlayerCloud } from './fakes'
import type { PlayerCloud } from './gateway'
import { LIVE_CARDS, LIVE_DECK, LIVE_GAMES, LIVE_MATCH, LIVE_MATCH_NO_GAMES, LIVE_PRECON, LIVE_USER } from './liveFixtures'
import { gameRecord, type Doc, type SyncMeta } from './liveShape'

const UID = 'uid-1'
const LIVE = { user: LIVE_USER, decks: [LIVE_DECK, LIVE_PRECON], matches: [LIVE_MATCH, LIVE_MATCH_NO_GAMES], games: LIVE_GAMES }

function makeAuth() {
  const listeners = new Listeners()
  let user: AppUser | null = null
  return {
    user: () => user,
    subscribe: listeners.subscribe.bind(listeners),
    set(uid: string | null) {
      user = uid ? { uid, anonymous: false, admin: false, createdAt: '2026-12-02T00:00:00.000Z' } : null
      listeners.notify()
    },
  }
}

function setup(opts: { uid?: string | null; seed?: boolean; cloud?: MemoryPlayerCloud; cloudPromise?: Promise<PlayerCloud>; blocked?: () => boolean } = {}) {
  const cloud = opts.cloud ?? new MemoryPlayerCloud()
  if (opts.seed) cloud.seed(UID, LIVE)
  const auth = makeAuth()
  if (opts.uid !== null) auth.set(opts.uid ?? UID)
  let shown = 0
  let signedOut = 0
  const repo = new CloudDeckRepository({ cloud: opts.cloudPromise ?? Promise.resolve(cloud), auth, cards: new InMemoryCardService(LIVE_CARDS), onCloudData: () => shown++, onSignedOut: () => signedOut++, blocked: opts.blocked, now: () => '2026-12-03T12:00:00.000Z' })
  return { cloud, auth, repo, shown: () => shown, signedOut: () => signedOut }
}

const deck: Deck = {
  id: 'deck-guid-9',
  name: 'Mono Red',
  format: 'Standard',
  colors: ['R'],
  cards: [{ name: 'Monastery Swiftspear', count: 4, colors: ['R'], type: 'creature', grpId: 201, manaValue: 1, manaCost: '{R}' }],
  sideboard: [],
  source: 'arena',
  updatedAt: '2026-12-01T08:00:00.000Z',
}
const game = (over: Partial<MatchResult> = {}): MatchResult => ({
  id: 'm-9', matchId: 'm-9', gameNo: 1, deckId: deck.id, format: 'Standard', playedAt: '2026-12-01T09:12:00.000Z', won: true, opponentColors: [],
  onPlay: true, turns: 6, gameTurns: 11, bo: 'Bo1', minutes: 12, eventId: 'Ladder', gameWins: 1, gameLosses: 0, matchOutcome: 'win', ...over,
})
const SYNC: SyncMeta = { at: '2026-12-01T10:00:00.000Z', source: 'web (Lab)', logsRead: 2, detailedLogsEnabled: true, playerId: 'WIZ123', playerName: 'Player#12345' }
const six = Array.from({ length: 6 }, () => [20, 20] as [number, number])

/** Games left in this browser by the test period (flag off): the old key, and whose log they came from. */
function leaveLegacy(from: { id?: string; tag?: string } | null = { id: 'WIZ123', tag: 'Player#12345' }) {
  localStorage.setItem(PLAYER_DATA_KEY, JSON.stringify({ decks: [deck], matches: [game({ id: 'old-1', matchId: 'old-1' }), game({ id: 'old-2', matchId: 'old-2' })], ranks: [] }))
  if (from) localStorage.setItem('acl-synced-from', JSON.stringify({ ...from, logs: 1, at: '2026-11-01T00:00:00.000Z' }))
}

describe('CloudDeckRepository: reading the account', () => {
  it('shows an existing player their games from the account: every match the live app counted', async () => {
    const { repo, shown } = setup({ seed: true })
    await repo.whenIdle()
    expect(repo.listDecks().map((d) => d.id).sort()).toEqual(['deck-guid-1', 'deck-guid-precon'])
    expect([...new Set(repo.allMatches().map((m) => m.matchId))].sort()).toEqual(['match-1', 'match-old'])
    expect(repo.allMatches()).toHaveLength(4) // three stored games and the match with none
    expect(repo.ranks().map((r) => r.tier)).toEqual(['Gold', 'Mythic'])
    expect(shown()).toBe(1)
    expect(repo.cloud().state).toBe('ready')
  })

  it('reading an account writes nothing to it', async () => {
    const { repo, cloud } = setup({ seed: true })
    await repo.whenIdle()
    expect(cloud.log).toEqual([])
  })

  it('notifies screens when the account’s games arrive', async () => {
    const { repo } = setup({ seed: true })
    let n = 0
    repo.subscribe(() => n++)
    await repo.whenIdle()
    expect(n).toBeGreaterThan(0)
  })

  it('says so when the account can’t be reached, and Try again reads it', async () => {
    const cloud = new MemoryPlayerCloud()
    cloud.failNextRead = true
    const { repo } = setup({ seed: true, cloud })
    await repo.whenIdle()
    expect(repo.cloud()).toMatchObject({ state: 'error', error: 'Reading your account took too long. Check your connection and try again.' })
    expect(repo.allMatches()).toEqual([])
    repo.retryCloud()
    await repo.whenIdle()
    expect(repo.cloud().state).toBe('ready')
    expect(repo.allMatches()).toHaveLength(4)
  })

  it('a backend that could not start is an error state, not an unhandled failure', async () => {
    const { repo } = setup({ cloudPromise: Promise.reject<PlayerCloud>(new Error('refused')) })
    await repo.whenIdle()
    expect(repo.cloud()).toMatchObject({ state: 'error', error: 'refused' })
  })
})

describe('CloudDeckRepository: saving a Sync', () => {
  it('saves a Sync in the live shape: games, then the match, then the deck, then the profile and a sync entry', async () => {
    const { repo, cloud } = setup()
    await repo.whenIdle()
    repo.importData({ decks: [deck], matches: [game()], ranks: [{ ladder: 'Constructed', tier: 'Gold', level: 2, season: 41, at: '2026-12-01T09:59:00.000Z' }], sync: SYNC })
    await repo.whenIdle()
    expect(cloud.log).toEqual(['arenaGames/m-9_1', 'arenaMatches/m-9', 'arenaDecks/deck-guid-9', 'user', 'syncs', 'stats/summary'])
    expect(cloud.doc(UID, 'arenaDecks/deck-guid-9')).toMatchObject({ arenaDeckId: 'deck-guid-9', name: 'Mono Red', mainboard: [{ grpId: 201, count: 4, name: 'Monastery Swiftspear' }], arenaPlayerId: 'WIZ123', savedAt: SYNC.at })
    expect(cloud.doc(UID, 'arenaMatches/m-9')).toMatchObject({ matchId: 'm-9', result: 'win', arenaDeckId: 'deck-guid-9', arenaDeckName: 'Mono Red', gameWins: 1, gameLosses: 0, arenaPlayerId: 'WIZ123', arenaPlayerName: 'Player#12345', savedAt: SYNC.at })
    expect(gameRecord(cloud.doc(UID, 'arenaGames/m-9_1')!)).toMatchObject({ match_id: 'm-9', game_number: 1, won: true, deck_name: 'Mono Red' })
    expect(cloud.userDoc(UID)).toMatchObject({
      arenaPlayerId: 'WIZ123', arenaAccounts: ['WIZ123'], lastLogSyncAt: SYNC.at, lastLogSyncSource: 'web (Lab)', archiveMatchCount: 1, archiveDeckCount: 1,
      lastLogSync: { at: SYNC.at, source: 'web (Lab)', logsRead: 2, decksSeen: 1, matchesSeen: 1, newMatches: 1, detailedLogsEnabled: true },
      rank: { constructed: { tier: 'Gold', level: 2, won: 0, lost: 0 }, seasonOrdinal: 41 },
    })
    expect(cloud.paths(UID, 'syncs')).toHaveLength(1)
  })

  it('syncing the same log twice stores each match, game and deck once', async () => {
    const { repo, cloud } = setup()
    await repo.whenIdle()
    repo.importData({ decks: [deck], matches: [game()], sync: SYNC })
    await repo.whenIdle()
    cloud.log.length = 0
    repo.importData({ decks: [deck], matches: [game()], sync: { ...SYNC, at: '2026-12-01T11:00:00.000Z' } })
    await repo.whenIdle()
    expect(cloud.log).toEqual(['user', 'syncs'])
    expect(cloud.userDoc(UID)).toMatchObject({ archiveMatchCount: 1, lastLogSync: { newMatches: 0 } })
  })

  it('a match the live app already stored is not written again, and its games keep the live fields', async () => {
    const { repo, cloud } = setup({ seed: true })
    await repo.whenIdle()
    const before = gameRecord(cloud.doc(UID, 'arenaGames/match-1_1')!)
    const lab = game({ id: 'match-1', matchId: 'match-1', deckId: 'deck-guid-1', bo: 'Bo3', timeline: { life: six, board: six, hand: six } })
    repo.importData({ decks: [], matches: [lab], sync: SYNC })
    await repo.whenIdle()
    expect(cloud.log).toEqual(['arenaGames/match-1_1', 'user', 'syncs', 'stats/summary'])
    const after = gameRecord(cloud.doc(UID, 'arenaGames/match-1_1')!)
    expect(after).toMatchObject(before)
    expect((after.lab as Doc).game).toMatchObject({ id: 'match-1', timeline: lab.timeline })
    expect(cloud.userDoc(UID)).toMatchObject({ archiveMatchCount: 2, isAdFree: true })
  })

  it('a deck the live app stored gains only the `lab` block: whose it is, when it was saved and its card names stay', async () => {
    const { repo, cloud } = setup()
    // The live app named a card the Lab's list does not know (999), from another Arena account.
    const stored = { ...LIVE_DECK, arenaPlayerId: 'OTHER', arenaPlayerName: 'Alt#99999', mainboard: [{ grpId: 101, count: 4, name: 'Llanowar Elves' }, { grpId: 999, count: 2, name: 'Brand New Card' }] }
    cloud.seed(UID, { decks: [stored] })
    await repo.whenIdle()
    const fromLog = repo.getDeck('deck-guid-1')!
    expect(fromLog.cards[1].name).toBe('Unknown card #999')
    repo.importData({ decks: [{ ...fromLog, hidden: true }], matches: [], sync: SYNC })
    await repo.whenIdle()
    const w = cloud.writes.flatMap((x) => x.write.decks ?? [])
    expect(w).toEqual([{ id: 'deck-guid-1', doc: { lab: { v: 1, format: 'Standard', colors: ['G'], hidden: true } }, fields: ['lab'] }])
    expect(cloud.doc(UID, 'arenaDecks/deck-guid-1')).toEqual({ ...stored, lab: { v: 1, format: 'Standard', colors: ['G'], hidden: true } })
    // And nothing more on the next Sync.
    cloud.log.length = 0
    repo.importData({ decks: [{ ...fromLog, hidden: true }], matches: [], sync: SYNC })
    await repo.whenIdle()
    expect(cloud.log).toEqual(['user', 'syncs'])
  })

  it('a live deck the player edited in Arena since is saved with its new list, and keeps Arena’s format', async () => {
    const { repo, cloud } = setup()
    cloud.seed(UID, { decks: [{ ...LIVE_DECK, format: 'Explorer' }] })
    await repo.whenIdle()
    const edited = { ...repo.getDeck('deck-guid-1')!, updatedAt: '2026-12-01T08:00:00.000Z', cards: [{ ...repo.getDeck('deck-guid-1')!.cards[0], count: 3 }] }
    repo.importData({ decks: [edited], matches: [], sync: SYNC })
    await repo.whenIdle()
    expect(cloud.doc(UID, 'arenaDecks/deck-guid-1')).toMatchObject({ format: 'Explorer', mainboard: [{ grpId: 101, count: 3, name: 'Llanowar Elves' }], lastUpdated: '2026-12-01T08:00:00.000Z', arenaPlayerId: 'WIZ123', savedAt: SYNC.at })
  })

  it('made-up decks (for games whose deck was never stored) are not saved as Arena decks', async () => {
    const { repo, cloud } = setup()
    await repo.whenIdle()
    repo.importData({ decks: [{ ...deck, id: 'old-app:Ladder', cards: [] }], matches: [game({ deckId: 'old-app:Ladder' })] })
    await repo.whenIdle()
    expect(cloud.paths(UID, 'arenaDecks')).toEqual([])
    expect(cloud.doc(UID, 'arenaMatches/m-9')).not.toHaveProperty('arenaDeckId')
  })

  it('a game the server refuses fails alone: its match waits for it, the rest is saved, and the next Sync sends it', async () => {
    const { repo, cloud } = setup()
    await repo.whenIdle()
    cloud.refuse.add('arenaGames/bad_2')
    const bad = [game({ id: 'bad', matchId: 'bad', bo: 'Bo3' }), game({ id: 'bad-g2', matchId: 'bad', gameNo: 2, bo: 'Bo3' })]
    repo.importData({ decks: [deck], matches: [game(), ...bad], sync: SYNC })
    await repo.whenIdle()
    expect(cloud.paths(UID, 'arenaGames')).toEqual(['arenaGames/bad_1', 'arenaGames/m-9_1'])
    expect(cloud.paths(UID, 'arenaMatches')).toEqual(['arenaMatches/m-9'])
    expect(cloud.userDoc(UID)).toMatchObject({ archiveMatchCount: 1 })
    expect(repo.cloud()).toMatchObject({ state: 'error' })
    expect(repo.allMatches()).toHaveLength(3)
    cloud.refuse.clear()
    repo.importData({ decks: [deck], matches: [game(), ...bad], sync: SYNC })
    await repo.whenIdle()
    expect(cloud.paths(UID, 'arenaMatches')).toEqual(['arenaMatches/bad', 'arenaMatches/m-9'])
    expect(cloud.userDoc(UID)).toMatchObject({ archiveMatchCount: 2 })
    expect(repo.cloud().state).toBe('ready')
  })

  it('a failed save keeps the games here, says so, and they are sent after a reload', async () => {
    const cloud = new MemoryPlayerCloud()
    const first = setup({ cloud })
    await first.repo.whenIdle()
    cloud.failNextWrite = true
    first.repo.importData({ decks: [deck], matches: [game()], sync: SYNC })
    await first.repo.whenIdle()
    expect(first.repo.cloud().state).toBe('error')
    expect(first.repo.allMatches()).toHaveLength(1)
    // The page is opened again, still signed in.
    const again = setup({ cloud })
    await again.repo.whenIdle()
    expect(again.repo.allMatches()).toHaveLength(1)
    expect(cloud.paths(UID, 'arenaMatches')).toEqual(['arenaMatches/m-9'])
    // Saved under the Arena account the games came from, though this save had no Sync with it.
    expect(cloud.doc(UID, 'arenaMatches/m-9')).toMatchObject({ arenaPlayerId: 'WIZ123', arenaPlayerName: 'Player#12345' })
  })
})

describe('CloudDeckRepository: whose data', () => {
  it('saves nothing and keeps nothing while signed out', async () => {
    const { repo, cloud } = setup({ uid: null })
    expect(repo.importData({ decks: [deck], matches: [game()], sync: SYNC })).toBe(0)
    await repo.whenIdle()
    expect([cloud.reads, cloud.writes.length]).toEqual([0, 0])
    expect(repo.allMatches()).toEqual([])
    expect(repo.canSync()).toBe(false)
  })

  it('signing out clears this browser’s copy and tells the app to clear the rest', async () => {
    const { repo, auth, signedOut } = setup({ seed: true })
    await repo.whenIdle()
    expect(Object.keys(localStorage).some((k) => k.includes(UID))).toBe(true)
    auth.set(null)
    expect(repo.allMatches()).toEqual([])
    expect(repo.listDecks()).toEqual([])
    expect(repo.ranks()).toEqual([])
    expect(Object.keys(localStorage).filter((k) => k.includes(UID))).toEqual([])
    expect(signedOut()).toBe(1)
  })

  it('another account on the same browser sees and saves only its own games', async () => {
    const { repo, cloud, auth } = setup()
    await repo.whenIdle()
    repo.importData({ decks: [deck], matches: [game()], sync: SYNC })
    await repo.whenIdle()
    auth.set(null)
    auth.set('uid-2')
    await repo.whenIdle()
    expect(repo.allMatches()).toEqual([])
    expect(cloud.paths('uid-2', 'arenaMatches')).toEqual([])
    expect(cloud.paths(UID, 'arenaMatches')).toEqual(['arenaMatches/m-9'])
  })

  it('a copy left by an account that never signed out here is dropped when someone else signs in', async () => {
    const cloud = new MemoryPlayerCloud()
    const first = setup({ cloud })
    await first.repo.whenIdle()
    cloud.failNextWrite = true // a game that never reached the first account
    first.repo.importData({ decks: [deck], matches: [game()], sync: SYNC })
    await first.repo.whenIdle()
    const second = setup({ cloud, uid: 'uid-2' })
    await second.repo.whenIdle()
    expect(second.repo.allMatches()).toEqual([])
    expect(cloud.paths('uid-2', 'arenaMatches')).toEqual([])
    expect(Object.keys(localStorage).filter((k) => k.includes(UID))).toEqual([])
  })

  it('the account is the source of truth: games deleted from it elsewhere are not brought back from this browser', async () => {
    const cloud = new MemoryPlayerCloud()
    const first = setup({ cloud })
    await first.repo.whenIdle()
    first.repo.importData({ decks: [deck], matches: [game()], sync: SYNC })
    await first.repo.whenIdle()
    await cloud.resetSynced(UID) // "Delete my data" on another device
    cloud.log.length = 0
    const again = setup({ cloud })
    await again.repo.whenIdle()
    expect(again.repo.allMatches()).toEqual([])
    expect(again.repo.listDecks()).toEqual([])
    expect(cloud.log).toEqual([])
  })
})

describe('CloudDeckRepository: games left in this browser by the test period', () => {
  it('are never uploaded on their own: they are offered once, with the Arena name and the count', async () => {
    leaveLegacy()
    const { repo, cloud } = setup()
    await repo.whenIdle()
    expect(cloud.log).toEqual([])
    expect(repo.allMatches()).toEqual([])
    expect(repo.cloud().offer).toEqual({ playerName: 'Player#12345', playerId: 'WIZ123', games: 2 })
  })

  it('accepting saves them to the account under that Arena account, and the offer is over', async () => {
    leaveLegacy()
    const { repo, cloud } = setup()
    await repo.whenIdle()
    await repo.acceptLocalOffer()
    expect(cloud.paths(UID, 'arenaMatches')).toEqual(['arenaMatches/old-1', 'arenaMatches/old-2'])
    expect(cloud.doc(UID, 'arenaMatches/old-1')).toMatchObject({ arenaPlayerId: 'WIZ123', arenaPlayerName: 'Player#12345' })
    expect(cloud.doc(UID, 'arenaDecks/deck-guid-9')).toMatchObject({ arenaPlayerId: 'WIZ123' })
    expect(cloud.userDoc(UID)).toMatchObject({ arenaAccounts: ['WIZ123'] })
    expect(repo.allMatches()).toHaveLength(2)
    expect(repo.cloud().offer).toBeNull()
    expect(localStorage.getItem(PLAYER_DATA_KEY)).toBeNull()
    const later = setup({ cloud })
    await later.repo.whenIdle()
    expect(later.repo.cloud().offer).toBeNull()
  })

  it('declining leaves them where they were and never asks again', async () => {
    leaveLegacy()
    const cloud = new MemoryPlayerCloud()
    const { repo } = setup({ cloud })
    await repo.whenIdle()
    repo.declineLocalOffer()
    expect(repo.cloud().offer).toBeNull()
    expect(cloud.log).toEqual([])
    expect(localStorage.getItem(PLAYER_DATA_KEY)).not.toBeNull()
    const later = setup({ cloud })
    await later.repo.whenIdle()
    expect(later.repo.cloud().offer).toBeNull()
  })

  it('are offered when their Arena account is one of the account’s', async () => {
    leaveLegacy()
    const { repo } = setup({ seed: true }) // LIVE_USER.arenaAccounts: ['WIZ123']
    await repo.whenIdle()
    expect(repo.cloud().offer).toMatchObject({ playerId: 'WIZ123', games: 2 })
  })

  it('are not offered to an account that plays as someone else', async () => {
    leaveLegacy({ id: 'SOMEONE-ELSE', tag: 'Stranger#1' })
    const { repo, cloud } = setup({ seed: true })
    await repo.whenIdle()
    expect(repo.cloud().offer).toBeNull()
    await repo.acceptLocalOffer()
    expect(cloud.log).toEqual([])
  })

  it('are not offered when nothing says whose Arena account they came from', async () => {
    leaveLegacy(null)
    const { repo } = setup()
    await repo.whenIdle()
    expect(repo.cloud().offer).toBeNull()
  })
})

describe('CloudDeckRepository: Delete my data', () => {
  it('removes everything synced to the account, the live app’s documents included, and keeps the account', async () => {
    const { repo, cloud } = setup({ seed: true })
    await repo.whenIdle()
    repo.reset()
    await repo.whenIdle()
    expect(repo.allMatches()).toEqual([])
    expect(['arenaDecks', 'arenaMatches', 'arenaGames'].flatMap((c) => cloud.paths(UID, c))).toEqual([])
    expect(cloud.userDoc(UID)).toEqual({ displayName: 'player@example.com', createdAt: '2026-09-01T00:00:00.000Z', isAdFree: true, tutorialDone: true })
  })
})

describe('CloudDeckRepository: this browser’s copy', () => {
  it('a full browser storage is not a failed save: the account holds the games (its own failures show in cloud())', async () => {
    const { repo } = setup({ seed: true })
    await repo.whenIdle()
    const real = Storage.prototype.setItem
    Storage.prototype.setItem = () => { throw new DOMException('full', 'QuotaExceededError') }
    try {
      repo.importData({ decks: [deck], matches: [game()], sync: SYNC })
      expect(repo.saveFailed()).toBe(false)
    } finally {
      Storage.prototype.setItem = real
    }
    await repo.whenIdle()
  })

  it('caches the account’s games in the compact form and reads them back', async () => {
    const { repo } = setup()
    await repo.whenIdle()
    repo.importData({ decks: [deck], matches: [game({ list: { main: [[201, 4]] } }), game({ id: 'm-10', matchId: 'm-10', list: { main: [[201, 4]] } })], sync: SYNC })
    await repo.whenIdle()
    const key = Object.keys(localStorage).find((k) => k.startsWith(`${PLAYER_DATA_KEY}:`) && k.includes(UID) && !k.includes('pending') && !k.includes('from'))!
    const saved = JSON.parse(localStorage.getItem(key)!)
    expect(Object.keys(saved.lists)).toHaveLength(1)
    expect(saved.matches.every((m: { list?: unknown; listRef?: string }) => !m.list && m.listRef)).toBe(true)
  })
})

describe('CloudDeckRepository: what else a Sync writes (live sync_service.dart)', () => {
  it('writes the stats summary (Admin › All players) once the games are saved, in the shape the rules take', async () => {
    const { repo, cloud } = setup()
    await repo.whenIdle()
    repo.importData({ decks: [deck], matches: [game()], sync: SYNC })
    await repo.whenIdle()
    const summary = cloud.doc(UID, 'stats/summary')!
    expect(Object.keys(summary).sort()).toEqual(['asOf', 'd', 'mo', 't', 'updatedAt', 'v'])
    expect(summary).toMatchObject({ v: 1, asOf: '2026-12-03', updatedAt: 'server-time' })
    expect((summary.d as Doc)['2026-12-01']).toEqual({ 'Standard|Bo1': '1,1,1,1,1,1,0,0,0,1,720' })
    expect(cloud.log.indexOf('stats/summary')).toBeGreaterThan(cloud.log.indexOf('syncs'))
  })

  it('skips the summary when it is the same as the last one written from this browser', async () => {
    const { repo, cloud } = setup()
    await repo.whenIdle()
    repo.importData({ decks: [deck], matches: [game()], sync: SYNC })
    await repo.whenIdle()
    repo.importData({ decks: [deck], matches: [game()], sync: { ...SYNC, at: '2026-12-01T11:00:00.000Z' } })
    await repo.whenIdle()
    expect(cloud.log.filter((p) => p === 'stats/summary')).toHaveLength(1)
    repo.importData({ decks: [deck], matches: [game({ id: 'm-10', matchId: 'm-10' })], sync: { ...SYNC, at: '2026-12-01T12:00:00.000Z' } })
    await repo.whenIdle()
    expect(cloud.log.filter((p) => p === 'stats/summary')).toHaveLength(2)
  })

  it('a refused summary never fails the Sync', async () => {
    const { repo, cloud } = setup()
    await repo.whenIdle()
    cloud.refuse.add('stats/summary')
    repo.importData({ decks: [deck], matches: [game()], sync: SYNC })
    await repo.whenIdle()
    expect(repo.cloud()).toMatchObject({ state: 'ready', error: null })
    expect(cloud.doc(UID, 'arenaGames/m-9_1')).toBeDefined()
  })

  it('keeps the old app’s archetype and matchup boards in the summary (Coach, Admin and draft ratings read them)', async () => {
    const cloud = new MemoryPlayerCloud()
    cloud.seedSummary(UID, { v: 1, asOf: '2026-11-30', d: {}, mo: {}, t: { all: { 'Standard|Bo1': { a: { Burn: [3, 2] }, x: { 'Burn vs Control': [2, 1] } } }, '30d': { 'Standard|Bo1': { a: { Burn: [1, 1] } } } } })
    const { repo } = setup({ cloud })
    await repo.whenIdle()
    repo.importData({ decks: [deck], matches: [game()], sync: SYNC })
    await repo.whenIdle()
    const t = cloud.doc(UID, 'stats/summary')!.t as Record<string, Record<string, Doc>>
    expect(t.all['Standard|Bo1']).toMatchObject({ a: { Burn: [3, 2] }, x: { 'Burn vs Control': [2, 1] }, k: { 'Mono Red': [1, 1] } })
    expect(t['30d']['Standard|Bo1']).toMatchObject({ a: { Burn: [1, 1] } })
  })

  it('writes no summary when the existing one can’t be read (it would lose the old app’s boards)', async () => {
    const { repo, cloud } = setup()
    await repo.whenIdle()
    cloud.failNextSummaryRead = true
    repo.importData({ decks: [deck], matches: [game()], sync: SYNC })
    await repo.whenIdle()
    expect(repo.cloud()).toMatchObject({ state: 'ready', error: null })
    expect(cloud.doc(UID, 'stats/summary')).toBeUndefined()
  })

  it('writes logFingerprints whole: the old app’s entries as they are, this Sync’s stamped with its time', async () => {
    const cloud = new MemoryPlayerCloud()
    cloud.seed(UID, { user: { logFingerprints: { 'Player.log_old': 'p7:10:abc', tabs: 'x', 'Player.log_both': 'p7:1:live' } } })
    const { repo } = setup({ cloud })
    await repo.whenIdle()
    repo.importData({ decks: [deck], matches: [game()], sync: { ...SYNC, fingerprints: { 'Player.log_new': 'lab1:5:def', 'Player.log_both': 'lab1:1:lab' } } })
    await repo.whenIdle()
    // A log the old app parsed itself keeps its entry (its parse is fuller; it should not read it again).
    expect(cloud.userDoc(UID)?.logFingerprints).toEqual({ 'Player.log_old': 'p7:10:abc', tabs: 'x', 'Player.log_both': 'p7:1:live', 'Player.log_new': `lab1:5:def@${SYNC.at}` })
    expect(cloud.userDoc(UID)?.arenaAccounts).toEqual(['WIZ123'])
  })

  it('keeps only the newest 50 of the Lab’s own fingerprints (the map never grows forever)', async () => {
    const cloud = new MemoryPlayerCloud()
    const old = Object.fromEntries(Array.from({ length: 60 }, (_, i) => [`Player.log_${i}`, `lab1:1:h${i}@2026-11-${String(1 + (i % 28)).padStart(2, '0')}T00:00:${String(i).padStart(2, '0')}.000Z`]))
    cloud.seed(UID, { user: { logFingerprints: { ...old, 'Player.log_live': 'p7:10:abc' } } })
    const { repo } = setup({ cloud })
    await repo.whenIdle()
    repo.importData({ decks: [deck], matches: [game()], sync: { ...SYNC, fingerprints: { 'Player.log_new': 'lab1:5:def' } } })
    await repo.whenIdle()
    const prints = cloud.userDoc(UID)?.logFingerprints as Record<string, string>
    const lab = Object.keys(prints).filter((k) => prints[k].startsWith('lab1:'))
    expect(lab).toHaveLength(50)
    expect(prints['Player.log_new']).toBe(`lab1:5:def@${SYNC.at}`)
    expect(prints['Player.log_live']).toBe('p7:10:abc')
    // The oldest go: day 1 (i = 0, 28, 56) is among the first dropped.
    expect(prints).not.toHaveProperty('Player.log_0')
    expect(prints).toHaveProperty('Player.log_27')
  })
})

describe('CloudDeckRepository: a blocked account writes nothing', () => {
  it('refuses a Sync and Delete my data while blocked', async () => {
    let blocked = false
    const { repo, cloud } = setup({ seed: true, blocked: () => blocked })
    await repo.whenIdle()
    blocked = true
    expect(repo.canSync()).toBe(false)
    expect(repo.importData({ decks: [deck], matches: [game()], sync: SYNC })).toBe(0)
    repo.reset()
    await repo.whenIdle()
    expect(cloud.writes).toHaveLength(0)
    expect(cloud.paths(UID, 'arenaGames').length).toBeGreaterThan(0)
  })
})
