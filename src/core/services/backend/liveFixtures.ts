/**
 * Documents shaped exactly as the live app (mtgArenaCoach) stores them, built
 * from its Dart `toMap` code: `ArenaDeck.toMap` + `LogArchive.accountTag`
 * (arenaDecks), `MatchResult.toMap` (arenaMatches), `GameParser`'s game map
 * wrapped by `_FirestoreGameDocs.write` (arenaGames), `PlayerRank.toMap` and
 * `LogArchive.userDocUpdate` (users/{uid}). Synthetic data, nobody's account.
 */
import type { CardInfo } from '../../cards/cardInfo'
import type { Doc } from './liveShape'

export const LIVE_CARDS: CardInfo[] = [
  { grpId: 101, name: 'Llanowar Elves', colors: ['G'], typeLine: 'Creature — Elf Druid', manaValue: 1, manaCost: '{G}' },
  { grpId: 102, name: 'Forest', colors: [], typeLine: 'Basic Land — Forest', manaValue: 0 },
  { grpId: 103, name: 'Cut Down', colors: ['B'], typeLine: 'Instant', manaValue: 1, manaCost: '{B}' },
  { grpId: 201, name: 'Monastery Swiftspear', colors: ['R'], typeLine: 'Creature — Human Monk', manaValue: 1, manaCost: '{R}' },
  { grpId: 202, name: 'Mountain', colors: [], typeLine: 'Basic Land — Mountain', manaValue: 0 },
]

/** users/{uid}/arenaDecks/{arenaDeckId}, as `saveLogArchive` writes it. */
export const LIVE_DECK: Doc = {
  arenaDeckId: 'deck-guid-1',
  name: 'Golgari Midrange',
  format: 'Standard',
  mainboard: [
    { grpId: 101, count: 4, name: 'Llanowar Elves' },
    { grpId: 102, count: 20, name: 'Forest' },
  ],
  sideboard: [{ grpId: 103, count: 2 }],
  lastUpdated: '2026-11-20T18:00:00.000Z',
  arenaPlayerId: 'WIZ123',
  arenaPlayerName: 'Player#12345',
  savedAt: '2026-11-30T10:00:00.000Z',
}

/** A deck Arena handed out. */
export const LIVE_PRECON: Doc = {
  arenaDeckId: 'deck-guid-precon',
  name: 'CC ANB W (Precon)',
  mainboard: [{ grpId: 102, count: 60 }],
  sideboard: [],
  arenaProvided: true,
  savedAt: '2026-11-30T10:00:00.000Z',
}

/** users/{uid}/arenaMatches/{matchId}: a Bo3 won 2-1. */
export const LIVE_MATCH: Doc = {
  matchId: 'match-1',
  result: 'win',
  arenaDeckId: 'deck-guid-1',
  arenaDeckName: 'Golgari Midrange',
  opponent: 'Rival#54321',
  eventId: 'Traditional_Ladder',
  onPlay: true,
  gameWins: 2,
  gameLosses: 1,
  startedAt: '2026-11-30T09:00:00.000Z',
  endedAt: '2026-11-30T09:40:00.000Z',
  arenaPlayerId: 'WIZ123',
  arenaPlayerName: 'Player#12345',
  savedAt: '2026-11-30T10:00:00.000Z',
}

/** A match the old app kept no per-game detail for (synced before the game parser). */
export const LIVE_MATCH_NO_GAMES: Doc = {
  matchId: 'match-old',
  result: 'draw',
  arenaDeckId: 'deck-guid-1',
  arenaDeckName: 'Golgari Midrange',
  opponent: 'Old#1',
  eventId: 'Ladder',
  onPlay: false,
  gameWins: 0,
  gameLosses: 0,
  startedAt: '2026-10-01T09:00:00.000Z',
  endedAt: '2026-10-01T09:10:00.000Z',
  savedAt: '2026-10-01T10:00:00.000Z',
}

/** One game map as `GameParser` builds it (every key it writes). */
export function liveGameRecord(over: Doc = {}): Doc {
  return {
    match_id: 'match-1',
    game_number: 1,
    seat: 1,
    event: 'Traditional_Ladder',
    format: 'Standard',
    match_type: 'Bo3',
    ranked: true,
    limited_type: null,
    set_code: null,
    special_name: null,
    best_of: 3,
    event_name: 'Ranked Standard · Bo3',
    commander_grp_id: null,
    commander_name: null,
    opp_commander_grp_id: null,
    opp_commander_name: null,
    deck_id: 'deck-guid-1',
    deck_name: 'Golgari Midrange',
    deck_version: 'a1b2c3',
    deck_cards: [101, 101, 101, 101, 102, 102],
    deck_side: [103, 103],
    opponent: 'Rival#54321',
    started_at: '2026-11-30T09:00:00.000Z',
    ended_at: '2026-11-30T09:12:00.000Z',
    on_play: true,
    won: true,
    complete: true,
    end_reason: 'Game',
    end_how: 'damage',
    end_card: null,
    my_library: 40,
    opp_library: 38,
    milled: 0,
    opp_milled: 0,
    parser_version: 12,
    opponent_conceded: false,
    i_conceded: false,
    turns: 11,
    my_turns: 6,
    mulligans: 1,
    opp_mulligans: 0,
    opening_hand: [101, 102, 102, 102, 101, 102],
    opening_lands: 4,
    cards_drawn: 5,
    drawn: [101, 102, 102, 101, 102],
    cards_seen: [101, 102],
    cast: [[1, 101], [3, 101]],
    opp_cast: [[2, 201]],
    lands_played: 5,
    lands_by_turn3: 2,
    lands_by_turn4: 3,
    lands_by_turn5: 3,
    last_card_played: 101,
    last_spell_cast: 101,
    opp_last_card_played: 201,
    opp_cards: [201, 202],
    my_life: 14,
    damage_taken: 6,
    damage_dealt: 20,
    damage_sources: [[201, 6]],
    my_cards_removed: [],
    opp_cards_removed: [['destroy', 201, 103]],
    land_drops: [[1, 102], [3, 102]],
    draws: [[3, 101]],
    first_spell_turn: 1,
    tempo: [[1, 'me', 20, 20, 1, 0, 1, 0, 6, 7, 53, 53], [2, 'opp', 20, 20, 1, 1, 1, 1, 6, 6, 53, 52]],
    opp_life: 0,
    ...over,
  }
}

/** users/{uid}/arenaGames/{matchId}_{n} as `_FirestoreGameDocs.write` stores it (savedAt left to the store). */
export function liveGameDoc(record: Doc): Doc {
  return {
    data: JSON.stringify(record),
    ended_at: record.ended_at,
    deck_name: record.deck_name,
    format: record.format,
    match_type: record.match_type,
    complete: record.complete === true,
  }
}

export const LIVE_GAMES: Doc[] = [
  liveGameDoc(liveGameRecord()),
  liveGameDoc(liveGameRecord({ game_number: 2, on_play: false, won: false, end_reason: 'Concede', i_conceded: true, started_at: '2026-11-30T09:13:00.000Z', ended_at: '2026-11-30T09:25:00.000Z', my_turns: 5, turns: 10, mulligans: 0 })),
  liveGameDoc(liveGameRecord({ game_number: 3, on_play: true, won: true, started_at: '2026-11-30T09:26:00.000Z', ended_at: '2026-11-30T09:40:00.000Z' })),
]

/** users/{uid}: the fields a sync writes (`LogArchive.userDocUpdate`), next to the profile and server-only billing fields. */
export const LIVE_USER: Doc = {
  displayName: 'player@example.com',
  createdAt: '2026-09-01T00:00:00.000Z',
  isAdFree: true,
  arenaPlayerName: 'Player#12345',
  arenaPlayerId: 'WIZ123',
  arenaAccounts: ['WIZ123'],
  arenaAccountTags: { WIZ123: 'Player#12345' },
  lastLogSyncAt: '2026-11-30T10:00:00.000Z',
  lastLogSyncSource: 'windows',
  lastLogSync: { at: '2026-11-30T10:00:00.000Z', source: 'windows', logsRead: 2, decksSeen: 2, matchesSeen: 2, newMatches: 1, detailedLogsEnabled: true },
  archiveMatchCount: 2,
  archiveDeckCount: 2,
  rank: {
    constructed: { tier: 'Gold', level: 2, step: 3, won: 12, lost: 9 },
    limited: { tier: 'Mythic', percentile: 87.5, place: 0, won: 30, lost: 20 },
    seasonOrdinal: 41,
    updatedAt: '2026-11-30T09:59:00.000Z',
  },
}
