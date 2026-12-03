import { describe, expect, it } from 'vitest'
import type { Deck, MatchResult, RankInfo } from '../../models'
import { InMemoryCardService } from '../cardService'
import { LIVE_CARDS, LIVE_DECK, LIVE_GAMES, LIVE_MATCH, LIVE_MATCH_NO_GAMES, LIVE_PRECON, LIVE_USER, liveGameDoc, liveGameRecord } from './liveFixtures'
import { MAX_GAME_BYTES, deckToLive, docId, fromLive, gameDocFields, gameDocId, gameRecord, gameToLive, labBlock, matchesToLive, rankToLive, sameDeckContent, syncEntry, userDocUpdate, type Doc } from './liveShape'

const cards = new InMemoryCardService(LIVE_CARDS)

const labDeck: Deck = {
  id: 'deck-guid-9',
  name: 'Mono Red',
  format: 'Standard',
  colors: ['R'],
  cards: [
    { name: 'Monastery Swiftspear', count: 4, colors: ['R'], type: 'creature', grpId: 201, manaValue: 1, manaCost: '{R}' },
    { name: 'Mountain', count: 20, colors: [], type: 'land', grpId: 202, manaValue: 0 },
  ],
  sideboard: [{ name: 'Cut Down', count: 2, colors: ['B'], type: 'spell', kind: 'instant', grpId: 103, manaValue: 1, manaCost: '{B}' }],
  source: 'arena',
  updatedAt: '2026-12-01T08:00:00.000Z',
}

const labGame = (over: Partial<MatchResult> = {}): MatchResult => ({
  id: 'm-9',
  matchId: 'm-9',
  gameNo: 1,
  deckId: 'deck-guid-9',
  format: 'Standard',
  playedAt: '2026-12-01T09:12:00.000Z',
  won: true,
  opponentColors: ['G'],
  opponentCards: ['Llanowar Elves'],
  onPlay: true,
  turns: 6,
  gameTurns: 11,
  endReason: 'Game',
  bo: 'Bo3',
  minutes: 12,
  keptCards: 6,
  landsInOpener: 3,
  landsByTurn: [1, 2, 3, 3, 4, 5],
  drawn: ['Monastery Swiftspear'],
  timeline: { life: [[20, 20], [20, 17]], board: [[1, 0], [2, 1]], hand: [[6, 7], [5, 6]] },
  opponentName: 'Rival#54321',
  eventId: 'Traditional_Ladder',
  eventName: 'Ranked Standard · Bo3',
  gameWins: 2,
  gameLosses: 0,
  matchOutcome: 'win',
  ...over,
})

describe('document ids', () => {
  it('uses the live rule: a slash becomes an underscore', () => {
    expect(docId('a/b/c')).toBe('a_b_c')
    expect(gameDocId('m/1', 2)).toBe('m_1_2')
  })
})

describe('reading the live shape', () => {
  const read = () => fromLive({ user: LIVE_USER, decks: [LIVE_DECK, LIVE_PRECON], matches: [LIVE_MATCH, LIVE_MATCH_NO_GAMES], games: LIVE_GAMES }, cards)

  it('reads an archived deck with its cards named from the card list', () => {
    const d = read().decks.find((x) => x.id === 'deck-guid-1')!
    expect(d).toMatchObject({ name: 'Golgari Midrange', format: 'Standard', colors: ['G'], source: 'arena', updatedAt: '2026-11-20T18:00:00.000Z' })
    expect(d.cards).toEqual([
      expect.objectContaining({ name: 'Llanowar Elves', count: 4, grpId: 101, type: 'creature' }),
      expect.objectContaining({ name: 'Forest', count: 20, grpId: 102, type: 'land' }),
    ])
    expect(d.sideboard).toEqual([expect.objectContaining({ name: 'Cut Down', count: 2, grpId: 103 })])
    expect(d.hidden).toBeUndefined()
  })

  it('keeps a deck Arena handed out hidden', () => {
    expect(read().decks.find((x) => x.id === 'deck-guid-precon')!.hidden).toBe(true)
  })

  it('reads one record per stored game, with the match score on each', () => {
    const games = read().matches.filter((m) => m.matchId === 'match-1')
    expect(games.map((g) => [g.id, g.gameNo, g.won, g.onPlay])).toEqual([
      ['match-1', 1, true, true],
      ['match-1-g2', 2, false, false],
      ['match-1-g3', 3, true, true],
    ])
    expect(games[0]).toMatchObject({
      deckId: 'deck-guid-1', format: 'Standard', bo: 'Bo3', playedAt: '2026-11-30T09:12:00.000Z', minutes: 12,
      turns: 6, gameTurns: 11, keptCards: 6, landsInOpener: 4, endReason: 'Game', opponentName: 'Rival#54321',
      eventId: 'Traditional_Ladder', eventName: 'Ranked Standard · Bo3', gameWins: 2, gameLosses: 1,
      opponentColors: ['R'], opponentCards: ['Monastery Swiftspear'], drawn: ['Llanowar Elves'],
    })
    expect(games[1].postBoard).toBe(true)
  })

  it('carries Arena’s match result from arenaMatches onto each game', () => {
    expect(read().matches.filter((m) => m.matchId === 'match-1').every((g) => g.matchOutcome === 'win')).toBe(true)
  })

  it('reads a match without stored games as one record with its result', () => {
    const [m] = read().matches.filter((x) => x.matchId === 'match-old')
    expect(m).toMatchObject({ id: 'match-old', deckId: 'deck-guid-1', won: false, draw: true, matchOutcome: 'draw', onPlay: false, turns: 0, playedAt: '2026-10-01T09:10:00.000Z', minutes: 10, opponentName: 'Old#1', eventId: 'Ladder', gameWins: 0, gameLosses: 0, bo: 'Bo1', format: 'Standard' })
    expect(m.gameNo).toBeUndefined()
  })

  it('gives a game whose deck was never archived a deck of its own, so it still counts', () => {
    const out = fromLive({ decks: [], matches: [], games: [liveGameDoc(liveGameRecord({ match_id: 'x', deck_id: 'gone-deck', deck_name: 'Lost List' }))] }, cards)
    expect(out.matches).toHaveLength(1)
    expect(out.decks).toEqual([expect.objectContaining({ id: 'gone-deck', name: 'Lost List', source: 'arena' })])
  })

  it('leaves out a game the live app has not finished (complete: false), as its own screens do', () => {
    const out = fromLive({ decks: [LIVE_DECK], matches: [], games: [liveGameDoc(liveGameRecord({ won: null, complete: false }))] }, cards)
    expect(out.matches).toEqual([])
  })

  it('a finished game with no winner is a draw', () => {
    const out = fromLive({ decks: [LIVE_DECK], matches: [], games: [liveGameDoc(liveGameRecord({ won: null, complete: true }))] }, cards)
    expect(out.matches[0]).toMatchObject({ won: false, draw: true })
  })

  it('leaves play or draw unset when the live app did not know it', () => {
    const out = fromLive({ decks: [LIVE_DECK], matches: [{ ...LIVE_MATCH_NO_GAMES, onPlay: undefined }], games: [liveGameDoc(liveGameRecord({ on_play: null }))] }, cards)
    expect(out.matches.map((m) => 'onPlay' in m && m.onPlay !== undefined)).toEqual([false, false])
  })

  it('reads the ranks of both ladders', () => {
    expect(read().ranks).toEqual([
      expect.objectContaining({ ladder: 'Constructed', tier: 'Gold', level: 2, step: 3, season: 41, won: 12, lost: 9, at: '2026-11-30T09:59:00.000Z' }),
      expect.objectContaining({ ladder: 'Limited', tier: 'Mythic', mythicPercent: 87.5, won: 30, lost: 20 }),
    ])
  })

  it('reads an older game document stored as plain fields (no data string), as the live app does', () => {
    expect(gameRecord({ match_id: 'old', game_number: 1, won: true })).toEqual({ match_id: 'old', game_number: 1, won: true })
    expect(gameRecord(LIVE_GAMES[0]).match_id).toBe('match-1')
  })

  it('reads nothing from an empty account', () => {
    expect(fromLive({ decks: [], matches: [], games: [] }, cards)).toEqual({ decks: [], matches: [], ranks: [] })
  })
})

describe('writing the live shape', () => {
  it('writes a deck with exactly the fields ArenaDeck.fromMap reads, and the Lab’s own under `lab`', () => {
    const doc = deckToLive({ ...labDeck, hidden: true })
    expect(doc).toEqual({
      arenaDeckId: 'deck-guid-9',
      name: 'Mono Red',
      format: 'Standard',
      mainboard: [{ grpId: 201, count: 4, name: 'Monastery Swiftspear' }, { grpId: 202, count: 20, name: 'Mountain' }],
      sideboard: [{ grpId: 103, count: 2, name: 'Cut Down' }],
      lastUpdated: '2026-12-01T08:00:00.000Z',
      lab: { v: 1, mapped: true, format: 'Standard', colors: ['R'], hidden: true },
    })
  })

  it('keeps a Brawl commander out of the mainboard (the live list has none) and under `lab`', () => {
    const doc = deckToLive({ ...labDeck, format: 'Brawl', cards: [{ ...labDeck.cards[0], count: 1, commander: true }, labDeck.cards[1]] })
    expect(doc.mainboard).toEqual([{ grpId: 202, count: 20, name: 'Mountain' }])
    expect(doc.lab).toMatchObject({ format: 'Brawl', commander: [{ grpId: 201, count: 1 }] })
    // The Lab's own group names are not Arena deck formats: left out rather than written wrong.
    expect('format' in doc).toBe(false)
  })

  it('writes no name for a card the card list could not name (never "Unknown card #id")', () => {
    const doc = deckToLive({ ...labDeck, cards: [{ name: 'Unknown card #999', count: 2, colors: [], type: 'other', grpId: 999 }] })
    expect(doc.mainboard).toEqual([{ grpId: 999, count: 2 }])
  })

  it('marks a deck document the Lab made, and offers the `lab` block alone for a deck the live app stored', () => {
    expect((deckToLive(labDeck).lab as Doc).mapped).toBe(true)
    expect(labBlock(labDeck)).toEqual({ v: 1, format: 'Standard', colors: ['R'] })
  })

  it('tells when a stored deck already holds the same list (name, cards, edit time)', () => {
    const stored = { ...deckToLive(labDeck), arenaPlayerId: 'X', savedAt: 'then' }
    expect(sameDeckContent(labDeck, stored)).toBe(true)
    expect(sameDeckContent({ ...labDeck, cards: [{ ...labDeck.cards[0], count: 3 }, labDeck.cards[1]] }, stored)).toBe(false)
    expect(sameDeckContent({ ...labDeck, name: 'Renamed' }, stored)).toBe(false)
    expect(sameDeckContent({ ...labDeck, updatedAt: '2026-12-02T08:00:00.000Z' }, stored)).toBe(false)
    // A commander sits outside the live mainboard.
    const brawl = { ...labDeck, cards: [{ ...labDeck.cards[0], count: 1, commander: true }, labDeck.cards[1]] }
    expect(sameDeckContent(brawl, { ...stored, mainboard: [{ grpId: 202, count: 20 }] })).toBe(true)
  })

  it('leaves out cards with no Arena id (the live reader needs one)', () => {
    expect(deckToLive({ ...labDeck, cards: [{ name: 'Mystery', count: 1, colors: [], type: 'other' }] }).mainboard).toEqual([])
  })

  it('writes one match document per match, in MatchResult.toMap’s fields', () => {
    const games = [labGame(), labGame({ id: 'm-9-g2', gameNo: 2, playedAt: '2026-12-01T09:30:00.000Z', minutes: 15, onPlay: false })]
    expect(matchesToLive(games, () => 'Mono Red')).toEqual([{
      matchId: 'm-9', result: 'win', arenaDeckId: 'deck-guid-9', arenaDeckName: 'Mono Red', opponent: 'Rival#54321', eventId: 'Traditional_Ladder',
      onPlay: true, gameWins: 2, gameLosses: 0, startedAt: '2026-12-01T09:00:00.000Z', endedAt: '2026-12-01T09:30:00.000Z',
    }])
  })

  it('works a match result out from its games when Arena’s is unknown: a tie is a draw', () => {
    const one = (over: Partial<MatchResult>) => matchesToLive([labGame({ matchOutcome: undefined, ...over })], () => undefined)[0]
    expect(one({ gameWins: 1, gameLosses: 2, won: false }).result).toBe('loss')
    expect(one({ gameWins: 1, gameLosses: 1, won: false, draw: true }).result).toBe('draw')
    expect(one({ gameWins: undefined, gameLosses: undefined, won: true })).toMatchObject({ result: 'win', gameWins: 1, gameLosses: 0 })
  })

  it('writes a game in the live record’s field names, with the Lab’s record under `lab`', () => {
    const g = labGame()
    const { id, record } = gameToLive(g, labDeck)!
    expect(id).toBe('m-9_1')
    expect(record).toMatchObject({
      match_id: 'm-9', game_number: 1, event: 'Traditional_Ladder', format: 'Standard', match_type: 'Bo3', best_of: 3, ranked: true,
      event_name: 'Ranked Standard · Bo3', deck_id: 'deck-guid-9', deck_name: 'Mono Red', opponent: 'Rival#54321',
      started_at: '2026-12-01T09:00:00.000Z', ended_at: '2026-12-01T09:12:00.000Z', on_play: true, won: true, complete: true,
      end_reason: 'Game', opponent_conceded: false, i_conceded: false, turns: 11, my_turns: 6, mulligans: 1, opening_lands: 3,
    })
    expect(record.lab).toEqual({ v: 1, mapped: true, game: g })
  })

  it('writes the match result on every game of the match (the live app reads match_won), none for a draw', () => {
    expect(gameToLive(labGame({ won: false, matchOutcome: 'win' }), labDeck)!.record.match_won).toBe(true)
    expect(gameToLive(labGame({ matchOutcome: 'loss' }), labDeck)!.record.match_won).toBe(false)
    expect('match_won' in gameToLive(labGame({ matchOutcome: 'draw' }), labDeck)!.record).toBe(false)
    expect('match_won' in gameToLive(labGame({ matchOutcome: undefined }), labDeck)!.record).toBe(false)
  })

  it('writes the deck list a game was played with (card ids, one per copy) only when it is known', () => {
    // Game 1, and the deck was last edited before the game.
    const known = gameToLive(labGame(), labDeck)!.record
    expect((known.deck_cards as number[]).length).toBe(24)
    expect((known.deck_cards as number[]).filter((id) => id === 201)).toHaveLength(4)
    expect(known.deck_side).toEqual([103, 103])
    // Edited after the game, edit time unknown, or a sideboarded game: the list may differ, so none.
    expect('deck_cards' in gameToLive(labGame(), { ...labDeck, updatedAt: '2026-12-01T12:00:00.000Z' })!.record).toBe(false)
    expect('deck_cards' in gameToLive(labGame(), { ...labDeck, updatedAt: undefined })!.record).toBe(false)
    expect('deck_cards' in gameToLive(labGame({ id: 'm-9-g2', gameNo: 2 }), labDeck)!.record).toBe(false)
  })

  it('writes play or draw only when the Lab knows it', () => {
    expect(gameToLive(labGame({ onPlay: undefined }), labDeck)!.record.on_play).toBeNull()
    expect('onPlay' in matchesToLive([labGame({ onPlay: undefined })], () => undefined)[0]).toBe(false)
  })

  it('keeps a very long game under Firestore’s document size: the timeline goes first, then the whole `lab` block', () => {
    const long = (n: number) => Array.from({ length: n }, (_, i): [number, number] => [i, i])
    const big = labGame({ timeline: { life: long(40_000), board: long(40_000), hand: long(40_000) } })
    const trimmed = gameToLive(big, labDeck)!.record
    expect(JSON.stringify(trimmed).length).toBeLessThan(MAX_GAME_BYTES)
    expect(((trimmed.lab as Doc).game as Doc).timeline).toBeUndefined()
    expect(((trimmed.lab as Doc).game as Doc).landsByTurn).toEqual(big.landsByTurn)
    const huge = labGame({ drawn: Array.from({ length: 60_000 }, (_, i) => `A very long card name number ${i}`) })
    const bare = gameToLive(huge, labDeck)!.record
    expect(JSON.stringify(bare).length).toBeLessThan(MAX_GAME_BYTES)
    expect('lab' in bare).toBe(false)
    expect(bare).toMatchObject({ match_id: 'm-9', game_number: 1, won: true })
    // Still readable, from the live fields.
    expect(fromLive({ decks: [], matches: [], games: [gameDocFields(bare)] }, cards).matches[0]).toMatchObject({ id: 'm-9', won: true, turns: 6 })
  })

  it('writes a drawn game as won: null, and a concession as the live flags', () => {
    expect(gameToLive(labGame({ won: false, draw: true }), labDeck)!.record.won).toBeNull()
    expect(gameToLive(labGame({ won: false, endReason: 'Concede' }), labDeck)!.record).toMatchObject({ i_conceded: true, opponent_conceded: false })
  })

  it('names the format as the live app labels it', () => {
    const label = (over: Partial<MatchResult>) => gameToLive(labGame(over), labDeck)!.record.format
    expect(label({ format: 'Other' })).toBe('Other constructed')
    expect(label({ format: 'Brawl', brawlVariant: 'Historic Brawl' })).toBe('Historic Brawl')
    expect(label({ format: 'Brawl' })).toBe('Standard Brawl')
    expect(label({ format: 'Limited' })).toBe('Limited')
  })

  it('writes no game document for a match the log gave no games for', () => {
    expect(gameToLive(labGame({ gameNo: undefined, turns: 0 }), labDeck)).toBeNull()
  })

  it('adds to a game the live app already stored instead of replacing it', () => {
    const existing = liveGameRecord({ match_id: 'm-9' })
    const { record } = gameToLive(labGame(), labDeck, existing)!
    expect(record).toEqual({ ...existing, lab: { v: 1, game: labGame() } })
    // And again later (the Lab's record changed): still the live app's fields, only `lab` moves.
    const later = gameToLive(labGame({ opponentArchetype: 'Elves' }), labDeck, record)!.record
    expect(later).toEqual({ ...existing, lab: { v: 1, game: labGame({ opponentArchetype: 'Elves' }) } })
  })

  it('rewrites a game only the Lab stored when its record changes', () => {
    const first = gameToLive(labGame({ won: false, draw: true }), labDeck)!.record
    const fixed = gameToLive(labGame(), labDeck, first)!.record
    expect(fixed).toEqual(gameToLive(labGame(), labDeck)!.record)
  })

  it('wraps a game as the live store does: a JSON string and the filter fields', () => {
    const { record } = gameToLive(labGame(), labDeck)!
    const doc = gameDocFields(record)
    expect(Object.keys(doc).sort()).toEqual(['complete', 'data', 'deck_name', 'ended_at', 'format', 'match_type'])
    expect(doc).toMatchObject({ ended_at: '2026-12-01T09:12:00.000Z', deck_name: 'Mono Red', format: 'Standard', match_type: 'Bo3', complete: true })
    expect(JSON.parse(doc.data as string)).toEqual(record)
  })

  it('writes the newest rank of each ladder as PlayerRank.toMap does', () => {
    const ranks: RankInfo[] = [
      { ladder: 'Constructed', tier: 'Silver', level: 1, season: 40, won: 5, lost: 5, at: '2026-10-30T00:00:00.000Z' },
      { ladder: 'Constructed', tier: 'Gold', level: 2, step: 3, season: 41, won: 12, lost: 9, at: '2026-11-30T09:59:00.000Z' },
      { ladder: 'Limited', tier: 'Mythic', level: 1, mythicPercent: 87.5, season: 41, won: 30, lost: 20, at: '2026-11-30T09:59:00.000Z' },
    ]
    expect(rankToLive(ranks)).toEqual({
      constructed: { tier: 'Gold', level: 2, step: 3, won: 12, lost: 9 },
      limited: { tier: 'Mythic', level: 1, percentile: 87.5, won: 30, lost: 20 },
      seasonOrdinal: 41,
      updatedAt: '2026-11-30T09:59:00.000Z',
    })
    expect(rankToLive([])).toBeUndefined()
  })

  it('writes the sync entry and the profile fields LogArchive writes', () => {
    const sync = { at: '2026-12-01T10:00:00.000Z', source: 'web (Lab)', logsRead: 2, detailedLogsEnabled: true, playerId: 'WIZ123', playerName: 'Player#12345' }
    const entry = syncEntry(sync, { decksSeen: 3, matchesSeen: 10, newMatches: 4 })
    expect(entry).toEqual({ at: '2026-12-01T10:00:00.000Z', source: 'web (Lab)', logsRead: 2, decksSeen: 3, matchesSeen: 10, newMatches: 4, detailedLogsEnabled: true })
    expect(userDocUpdate(sync, entry, { totalMatches: 68, totalDecks: 7 })).toEqual({
      arenaPlayerName: 'Player#12345',
      arenaPlayerId: 'WIZ123',
      lastLogSyncAt: '2026-12-01T10:00:00.000Z',
      lastLogSyncSource: 'web (Lab)',
      lastLogSync: entry,
      archiveMatchCount: 68,
      archiveDeckCount: 7,
      arenaAccountTags: { WIZ123: 'Player#12345' },
    })
  })
  it('writes what was read as logFingerprints, stamped with the Sync’s time (merged when the map can’t be read first)', () => {
    const sync = { at: '2026-12-01T10:00:00.000Z', source: 'web (Lab)', logsRead: 1, detailedLogsEnabled: true, fingerprints: { 'Player.log_1a2b': 'lab1:120:abc' } }
    const entry = syncEntry(sync, { decksSeen: 0, matchesSeen: 0, newMatches: 0 })
    expect(userDocUpdate(sync, entry, { totalMatches: 0, totalDecks: 0 }).logFingerprints).toEqual({ 'Player.log_1a2b': 'lab1:120:abc@2026-12-01T10:00:00.000Z' })
    expect(userDocUpdate({ ...sync, fingerprints: {} }, entry, { totalMatches: 0, totalDecks: 0 })).not.toHaveProperty('logFingerprints')
  })
})

describe('round trip', () => {
  it('a deck and its games written by the Lab read back the same', () => {
    const games = [labGame(), labGame({ id: 'm-9-g2', gameNo: 2, postBoard: true, playedAt: '2026-12-01T09:30:00.000Z', sideboard: { in: ['Cut Down'], out: ['Mountain'] } })]
    const deck: Deck = { ...labDeck, history: [{ at: '2026-12-01T08:00:00.000Z', added: [{ name: 'Mountain', count: 1 }], removed: [] }] }
    const out = fromLive({
      decks: [deckToLive(deck)],
      matches: matchesToLive(games, () => deck.name),
      games: games.map((g) => gameDocFields(gameToLive(g, deck)!.record)),
    }, cards)
    expect(out.matches).toEqual(games)
    expect(out.decks).toEqual([deck])
  })

  it('a match-level record written by the Lab reads back as one record', () => {
    const m = labGame({ gameNo: undefined, turns: 0, gameTurns: undefined, timeline: undefined, landsByTurn: undefined, keptCards: undefined, landsInOpener: undefined, drawn: undefined, opponentCards: undefined, opponentColors: [], endReason: undefined, minutes: 30, playedAt: '2026-12-01T09:30:00.000Z' })
    const out = fromLive({ decks: [deckToLive(labDeck)], matches: matchesToLive([m], () => labDeck.name), games: [] }, cards)
    expect(out.matches).toEqual([m])
  })
})

describe('shared fixture for the live repo', () => {
  // backend/fixtures/lab-written-documents.json: the documents the Lab writes, for the live app's Dart tests
  // to read (ArenaDeck.fromMap, MatchResult.fromMap, the game readers). Regenerate with UPDATE_FIXTURES=1.
  it('matches what the Lab writes today', async () => {
    const fs = await import('node:fs')
    const path = 'backend/fixtures/lab-written-documents.json'
    const games = [labGame(), labGame({ id: 'm-9-g2', gameNo: 2, postBoard: true, playedAt: '2026-12-01T09:30:00.000Z', onPlay: false, sideboard: { in: ['Cut Down'], out: ['Mountain'] } })]
    const sync = { at: '2026-12-01T10:00:00.000Z', source: 'web (Lab)', logsRead: 2, detailedLogsEnabled: true, playerId: 'WIZ123', playerName: 'Player#12345' }
    const entry = syncEntry(sync, { decksSeen: 1, matchesSeen: 1, newMatches: 1 })
    const made = {
      note: 'Documents exactly as the Lab (arenaCoachLab, src/core/services/backend/liveShape.ts) writes them under users/{uid}. Generated by liveShape.test.ts; do not edit by hand. The live app (mtgArenaCoach) should read this file in its Dart tests: ArenaDeck.fromMap(arenaDecks), MatchResult.fromMap(arenaMatches), and its game readers on jsonDecode(arenaGames[].data). savedAt on arenaGames is a server timestamp added at write time.',
      arenaDecks: { 'deck-guid-9': { ...deckToLive(labDeck), arenaPlayerId: 'WIZ123', arenaPlayerName: 'Player#12345', savedAt: sync.at } },
      arenaMatches: Object.fromEntries(matchesToLive(games, () => labDeck.name).map((m) => [docId(m.matchId as string), { ...m, arenaPlayerId: 'WIZ123', arenaPlayerName: 'Player#12345', savedAt: sync.at }])),
      arenaGames: Object.fromEntries(games.map((g) => { const t = gameToLive(g, labDeck)!; return [t.id, gameDocFields(t.record)] })),
      user: userDocUpdate(sync, entry, { totalMatches: 1, totalDecks: 1 }, [{ ladder: 'Constructed', tier: 'Gold', level: 2, step: 3, season: 41, won: 12, lost: 9, at: '2026-12-01T09:59:00.000Z' }]),
      sync: entry,
    }
    const text = JSON.stringify(made, null, 2) + '\n'
    if (process.env.UPDATE_FIXTURES) fs.writeFileSync(path, text)
    expect(fs.readFileSync(path, 'utf8')).toBe(text)
  })
})
