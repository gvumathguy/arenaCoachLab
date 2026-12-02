import { describe, expect, it } from 'vitest'
import type { Deck, MatchResult } from '../../models'
import type { AppUser } from '../accountService'
import { InMemoryCardService } from '../cardService'
import { Listeners } from '../listeners'
import { CloudDeckRepository } from './cloudDeckRepository'
import { MemoryPlayerCloud } from './fakes'
import { LIVE_CARDS, LIVE_DECK, LIVE_GAMES, LIVE_MATCH, LIVE_MATCH_NO_GAMES, LIVE_PRECON, LIVE_USER } from './liveFixtures'
import { gameRecord, type Doc, type SyncMeta } from './liveShape'

const UID = 'uid-1'
const LIVE = { user: LIVE_USER, decks: [LIVE_DECK, LIVE_PRECON], matches: [LIVE_MATCH, LIVE_MATCH_NO_GAMES], games: LIVE_GAMES }

function setup(opts: { uid?: string | null; seed?: boolean } = {}) {
  const cloud = new MemoryPlayerCloud()
  if (opts.seed) cloud.seed(UID, LIVE)
  const listeners = new Listeners()
  let user: AppUser | null = null
  const auth = {
    user: () => user,
    subscribe: listeners.subscribe.bind(listeners),
    set(uid: string | null, anonymous = false) {
      user = uid ? { uid, anonymous, admin: false, createdAt: '2026-12-02T00:00:00.000Z' } : null
      listeners.notify()
    },
  }
  if (opts.uid !== null) auth.set(opts.uid ?? UID)
  let shown = 0
  const repo = new CloudDeckRepository({ cloud: Promise.resolve(cloud), auth, cards: new InMemoryCardService(LIVE_CARDS), onCloudData: () => shown++ })
  return { cloud, auth, repo, shown: () => shown }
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

describe('CloudDeckRepository', () => {
  it('shows an existing player their games from the account: every match the live app counted', async () => {
    const { repo, shown } = setup({ seed: true })
    await repo.whenIdle()
    expect(repo.listDecks().map((d) => d.id).sort()).toEqual(['deck-guid-1', 'deck-guid-precon'])
    const matchIds = new Set(repo.allMatches().map((m) => m.matchId))
    expect([...matchIds].sort()).toEqual(['match-1', 'match-old'])
    expect(repo.allMatches()).toHaveLength(4) // three stored games and the match with none
    expect(repo.ranks().map((r) => r.tier)).toEqual(['Gold', 'Mythic'])
    expect(shown()).toBe(1)
    expect(repo.cloudState()).toBe('ready')
  })

  it('reading an account writes nothing to it', async () => {
    const { repo, cloud } = setup({ seed: true })
    await repo.whenIdle()
    expect(cloud.writes).toEqual([])
  })

  it('saves a Sync in the live shape: deck, one match, its games, the profile and a sync entry', async () => {
    const { repo, cloud } = setup()
    await repo.whenIdle()
    repo.importData({ decks: [deck], matches: [game()], ranks: [{ ladder: 'Constructed', tier: 'Gold', level: 2, season: 41, at: '2026-12-01T09:59:00.000Z' }], sync: SYNC })
    await repo.whenIdle()
    expect(cloud.doc(UID, 'arenaDecks/deck-guid-9')).toMatchObject({ arenaDeckId: 'deck-guid-9', name: 'Mono Red', mainboard: [{ grpId: 201, count: 4, name: 'Monastery Swiftspear' }], savedAt: SYNC.at })
    expect(cloud.doc(UID, 'arenaMatches/m-9')).toMatchObject({ matchId: 'm-9', result: 'win', arenaDeckId: 'deck-guid-9', arenaDeckName: 'Mono Red', gameWins: 1, gameLosses: 0, arenaPlayerId: 'WIZ123', arenaPlayerName: 'Player#12345', savedAt: SYNC.at })
    expect(gameRecord(cloud.doc(UID, 'arenaGames/m-9_1')!)).toMatchObject({ match_id: 'm-9', game_number: 1, won: true, deck_name: 'Mono Red' })
    expect(cloud.userDoc(UID)).toMatchObject({
      arenaPlayerId: 'WIZ123', arenaAccounts: ['WIZ123'], lastLogSyncAt: SYNC.at, lastLogSyncSource: 'web (Lab)', archiveMatchCount: 1, archiveDeckCount: 1,
      lastLogSync: { at: SYNC.at, source: 'web (Lab)', logsRead: 2, decksSeen: 1, matchesSeen: 1, newMatches: 1, detailedLogsEnabled: true },
      rank: { constructed: { tier: 'Gold', level: 2, won: 0, lost: 0 }, seasonOrdinal: 41 },
    })
    expect(cloud.paths(UID, 'syncs')).toHaveLength(1)
  })

  it('syncing the same log twice stores each match and game once', async () => {
    const { repo, cloud } = setup()
    await repo.whenIdle()
    repo.importData({ decks: [deck], matches: [game()], sync: SYNC })
    await repo.whenIdle()
    repo.importData({ decks: [deck], matches: [game()], sync: { ...SYNC, at: '2026-12-01T11:00:00.000Z' } })
    await repo.whenIdle()
    const second = cloud.writes[1].write
    expect([second.decks, second.matches, second.games]).toEqual([[], [], []])
    expect(second.user).toMatchObject({ archiveMatchCount: 1, lastLogSync: { newMatches: 0 } })
    expect(cloud.paths(UID, 'arenaMatches')).toEqual(['arenaMatches/m-9'])
  })

  it('a match the live app already stored is not written again, and its games keep the live fields', async () => {
    const { repo, cloud } = setup({ seed: true })
    await repo.whenIdle()
    const before = gameRecord(cloud.doc(UID, 'arenaGames/match-1_1')!)
    const lab = game({ id: 'match-1', matchId: 'match-1', deckId: 'deck-guid-1', bo: 'Bo3', timeline: { life: Array.from({ length: 6 }, () => [20, 20] as [number, number]), board: Array.from({ length: 6 }, () => [1, 0] as [number, number]), hand: Array.from({ length: 6 }, () => [6, 7] as [number, number]) } })
    repo.importData({ decks: [], matches: [lab], sync: SYNC })
    await repo.whenIdle()
    const w = cloud.writes[0].write
    expect(w.matches).toEqual([])
    expect(w.games.map((g) => g.id)).toEqual(['match-1_1'])
    const after = gameRecord(cloud.doc(UID, 'arenaGames/match-1_1')!)
    expect(after).toMatchObject(before)
    expect((after.lab as Doc).game).toMatchObject({ id: 'match-1', timeline: lab.timeline })
    expect(cloud.userDoc(UID)).toMatchObject({ archiveMatchCount: 2, isAdFree: true })
  })

  it('keeps games in this browser while signed out, and saves them to the account at sign-in', async () => {
    const { repo, cloud, auth } = setup({ uid: null })
    repo.importData({ decks: [deck], matches: [game()], sync: SYNC })
    await repo.whenIdle()
    expect(cloud.writes).toEqual([])
    expect(repo.allMatches()).toHaveLength(1)
    auth.set(UID)
    await repo.whenIdle()
    expect(cloud.paths(UID, 'arenaMatches')).toEqual(['arenaMatches/m-9'])
    expect(cloud.paths(UID, 'arenaGames')).toEqual(['arenaGames/m-9_1'])
    expect(cloud.paths(UID, 'arenaDecks')).toEqual(['arenaDecks/deck-guid-9'])
  })

  it('a guest has no account: nothing is read or written for one', async () => {
    const { repo, cloud, auth } = setup({ uid: null })
    auth.set('guest-1', true)
    repo.importData({ decks: [deck], matches: [game()], sync: SYNC })
    await repo.whenIdle()
    expect([cloud.reads, cloud.writes.length]).toEqual([0, 0])
  })

  it('never saves one account’s games to another: a different sign-in starts from that account’s own data', async () => {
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

  it('made-up decks (for games whose deck was never stored) are not saved as Arena decks', async () => {
    const { repo, cloud } = setup()
    await repo.whenIdle()
    repo.importData({ decks: [{ ...deck, id: 'old-app:Ladder', cards: [] }], matches: [game({ deckId: 'old-app:Ladder' })] })
    await repo.whenIdle()
    expect(cloud.paths(UID, 'arenaDecks')).toEqual([])
    expect(cloud.doc(UID, 'arenaMatches/m-9')).not.toHaveProperty('arenaDeckId')
  })

  it('Delete my data removes what was synced to the account too', async () => {
    const { repo, cloud } = setup({ seed: true })
    await repo.whenIdle()
    repo.reset()
    await repo.whenIdle()
    expect(repo.allMatches()).toEqual([])
    expect(cloud.paths(UID, 'arenaMatches')).toEqual([])
    expect(cloud.userDoc(UID)).toEqual({ displayName: 'player@example.com', createdAt: '2026-09-01T00:00:00.000Z', isAdFree: true })
  })

  it('a failed save keeps the games here, says so, and the next Sync sends them', async () => {
    const { repo, cloud } = setup()
    await repo.whenIdle()
    cloud.failNextWrite = true
    repo.importData({ decks: [deck], matches: [game()], sync: SYNC })
    await repo.whenIdle()
    expect(repo.cloudState()).toBe('error')
    expect(repo.allMatches()).toHaveLength(1)
    repo.importData({ decks: [deck], matches: [game()], sync: SYNC })
    await repo.whenIdle()
    expect(repo.cloudState()).toBe('ready')
    expect(cloud.paths(UID, 'arenaMatches')).toEqual(['arenaMatches/m-9'])
  })

  it('notifies screens when the account’s games arrive', async () => {
    const { repo } = setup({ seed: true })
    let n = 0
    repo.subscribe(() => n++)
    await repo.whenIdle()
    expect(n).toBeGreaterThan(0)
  })
})
