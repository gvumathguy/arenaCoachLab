import { describe, expect, it } from 'vitest'
import { InMemoryCardService } from '../services/cardService'
import { InMemoryDeckRepository } from '../services/deckRepository'
import { fromOldAppExport, importOldApp, parseCsv, readOldAppExport } from './oldAppExport'
import { gameFormat, record } from '../stats'
import { readZip } from './zip'

/** A minimal zip writer (stored or deflated entries), to test reading what the old app writes. */
async function zip(files: Record<string, string>, deflate = true): Promise<Uint8Array> {
  const enc = new TextEncoder()
  const parts: Uint8Array[] = []
  const central: Uint8Array[] = []
  let offset = 0
  for (const [name, text] of Object.entries(files)) {
    const raw = enc.encode(text)
    const data = deflate ? new Uint8Array(await new Response(new ReadableStream<Uint8Array>({ start(c) { c.enqueue(raw); c.close() } }).pipeThrough(new CompressionStream('deflate-raw') as unknown as TransformStream<Uint8Array, Uint8Array>)).arrayBuffer()) : raw
    const nameB = enc.encode(name)
    const local = new DataView(new ArrayBuffer(30))
    local.setUint32(0, 0x04034b50, true); local.setUint16(8, deflate ? 8 : 0, true)
    local.setUint32(18, data.length, true); local.setUint32(22, raw.length, true); local.setUint16(26, nameB.length, true)
    parts.push(new Uint8Array(local.buffer), nameB, data)
    const cd = new DataView(new ArrayBuffer(46))
    cd.setUint32(0, 0x02014b50, true); cd.setUint16(10, deflate ? 8 : 0, true)
    cd.setUint32(20, data.length, true); cd.setUint32(24, raw.length, true); cd.setUint16(28, nameB.length, true); cd.setUint32(42, offset, true)
    central.push(new Uint8Array(cd.buffer), nameB)
    offset += 30 + nameB.length + data.length
  }
  const cdSize = central.reduce((n, b) => n + b.length, 0)
  const end = new DataView(new ArrayBuffer(22))
  end.setUint32(0, 0x06054b50, true); end.setUint16(8, Object.keys(files).length, true); end.setUint16(10, Object.keys(files).length, true)
  end.setUint32(12, cdSize, true); end.setUint32(16, offset, true)
  const all = [...parts, ...central, new Uint8Array(end.buffer)]
  const out = new Uint8Array(all.reduce((n, b) => n + b.length, 0))
  let p = 0
  for (const b of all) { out.set(b, p); p += b.length }
  return out
}

const games = [
  { match_id: 'old-1', game_number: 1, started_at: '2026-10-01T18:00:00Z', ended_at: '2026-10-01T18:12:00Z', format: 'Pioneer', event: 'Explorer_Ladder', event_name: 'Ranked Pioneer', match_type: 'Bo3', deck_id: 'deck-theorist', deck_name: 'The Theorist', opponent: 'Rival', on_play: true, won: true, end_reason: 'Game', turns: 14, my_turns: 7, mulligans: 0, opening_lands: 3 },
  { match_id: 'old-1', game_number: 2, started_at: '2026-10-01T18:13:00Z', ended_at: '2026-10-01T18:30:00Z', format: 'Pioneer', event: 'Explorer_Ladder', match_type: 'Bo3', deck_id: 'deck-theorist', deck_name: 'The Theorist', opponent: 'Rival', on_play: false, won: true, turns: 19, my_turns: 9, mulligans: 1, opening_lands: 2 },
  { match_id: 'synced-1', game_number: 1, started_at: '2026-12-01T20:00:00Z', ended_at: '2026-12-01T20:10:00Z', format: 'Pioneer', match_type: 'Bo1', deck_id: 'deck-theorist', won: false, turns: 8, my_turns: 4 },
]
const decks = [{ deck_id: 'tab-1', name: 'The Theorist', arena_deck_id: 'deck-theorist', colors: 'U' }]
const deckLists = [{ deck_id: 'tab-1', board: 'main', card_id: 70, card_name: 'Jace Beleren', count: 4 }]
const cardsPerGame = [{ match_id: 'old-1', game_number: 1, kind: 'opponent_revealed', card_id: 80 }, { match_id: 'old-1', game_number: 1, kind: 'seen', card_id: 70 }]
const cards = new InMemoryCardService([
  { grpId: 70, name: 'Jace Beleren', colors: ['U'], typeLine: 'Legendary Planeswalker — Jace', manaValue: 3 },
  { grpId: 80, name: 'Lightning Strike', colors: ['R'], typeLine: 'Instant', manaValue: 2 },
])

describe('the old app’s formats the Lab used to fold together', () => {
  const row = (id: string, format: string, extra: object = {}) => ({ match_id: id, game_number: 1, ended_at: '2026-10-01T18:12:00Z', deck_id: `deck-${id}`, won: true, format, ...extra })
  const { matches, decks: ds } = fromOldAppExport({ games: [
    row('t', 'Timeless', { event: 'Timeless_Ladder' }), row('a', 'Alchemy'), row('o', 'Other constructed', { event: 'Historic_Pauper_Event' }), row('h', 'Historic'),
    row('sb', 'Standard Brawl', { event: 'Play_Brawl', commander: 'Kellan, the Kid' }), row('hb', 'Historic Brawl', { event: 'Play_Brawl_Historic', commander: 'Atraxa, Grand Unifier' }), row('cb', 'Competitive Brawl', { event: 'Brawl_Ladder' }),
  ] }, cards)
  const of = (id: string) => matches.find((m) => m.id === id)!
  it('Timeless is Timeless; Alchemy and the other constructed formats are Other', () => {
    expect(['t', 'a', 'o', 'h'].map((id) => of(id).format)).toEqual(['Timeless', 'Other', 'Other', 'Historic'])
    expect(ds.find((d) => d.id === 'deck-t')?.format).toBe('Timeless')
  })
  it('Brawl games keep their variant and commander', () => {
    expect(['sb', 'hb', 'cb'].map((id) => [of(id).format, of(id).brawlVariant])).toEqual([['Brawl', 'Standard Brawl'], ['Brawl', 'Historic Brawl'], ['Brawl', 'Competitive Brawl']])
    expect(of('hb').commander).toBe('Atraxa, Grand Unifier')
    expect(of('cb').commander).toBeUndefined()
    expect(of('t').brawlVariant).toBeUndefined()
  })
})

describe('importing the old app’s export', () => {
  it('reads stored and deflated zip entries', async () => {
    for (const deflate of [false, true]) {
      const files = await readZip(await zip({ 'arena-coach-export/json/games.json': '[1,2]', 'arena-coach-export/README.md': 'hi' }, deflate))
      expect(new TextDecoder().decode(files.get('arena-coach-export/json/games.json'))).toBe('[1,2]')
    }
  })
  it('adds the games the Lab is missing, as game records, and leaves synced ones (with their replay) alone', async () => {
    const z = await zip({ 'x/json/games.json': JSON.stringify(games), 'x/json/decks.json': JSON.stringify(decks), 'x/json/deck_lists.json': JSON.stringify(deckLists), 'x/json/cards_per_game.json': JSON.stringify(cardsPerGame) })
    const t = await readOldAppExport([{ name: 'arena-coach-export-2026-12-01.zip', bytes: z }])
    const synced = { id: 'synced-1', matchId: 'synced-1', deckId: 'deck-theorist', playedAt: '2026-12-01T20:10:00Z', won: false, opponentColors: [], onPlay: true, turns: 4, timeline: { life: [[20, 20]] as [number, number][], board: [], hand: [] } }
    const repo = new InMemoryDeckRepository([], [synced])
    const r = await importOldApp(t, cards, repo)
    expect(r).toEqual({ added: 2, decks: 1, total: 3 })
    const [g1, g2] = repo.getMatch('old-1')
    expect(g1).toMatchObject({ id: 'old-1', gameNo: 1, bo: 'Bo3', won: true, onPlay: true, turns: 7, gameTurns: 14, keptCards: 7, landsInOpener: 3, opponentName: 'Rival', opponentColors: ['R'], drawn: ['Jace Beleren'], minutes: 12 })
    expect(g2).toMatchObject({ id: 'old-1-g2', postBoard: true, keptCards: 6, onPlay: false })
    // The cards the opponent showed come along, so these games get a deck name or type too.
    expect(g1.opponentCards).toEqual(['Lightning Strike'])
    expect(g2.opponentCards).toBeUndefined()
    expect(repo.getDeck('deck-theorist')).toMatchObject({ name: 'The Theorist', format: 'Pioneer', colors: ['U'] })
    expect(repo.getDeck('deck-theorist')!.cards[0]).toMatchObject({ name: 'Jace Beleren', count: 4 })
    expect(repo.allMatches().find((m) => m.id === 'synced-1')!.timeline).toBeDefined()
    // Importing again adds nothing.
    expect((await importOldApp(t, cards, repo)).added).toBe(0)
  })
  it('gives games imported before the opponent’s cards were kept their cards on a second import', async () => {
    const z = await zip({ 'x/json/games.json': JSON.stringify(games), 'x/json/decks.json': JSON.stringify(decks), 'x/json/deck_lists.json': JSON.stringify(deckLists), 'x/json/cards_per_game.json': JSON.stringify(cardsPerGame) })
    const t = await readOldAppExport([{ name: 'arena-coach-export-2026-12-01.zip', bytes: z }])
    const repo = new InMemoryDeckRepository([], [])
    await importOldApp(t, cards, repo)
    // As an earlier build saved them: no cards.
    const before = repo.allMatches().map((m) => ({ ...m, opponentCards: undefined }))
    const older = new InMemoryDeckRepository(repo.listDecks(), before)
    expect(older.getMatch('old-1')[0].opponentCards).toBeUndefined()
    expect((await importOldApp(t, cards, older)).added).toBe(0)
    expect(older.getMatch('old-1')[0].opponentCards).toEqual(['Lightning Strike'])
    expect(older.allMatches()).toHaveLength(before.length)
  })
  it('adds the cards to a synced game that ended before turn 1 without losing what the Sync knew', async () => {
    const z = await zip({ 'x/json/games.json': JSON.stringify(games), 'x/json/decks.json': JSON.stringify(decks), 'x/json/deck_lists.json': JSON.stringify(deckLists), 'x/json/cards_per_game.json': JSON.stringify(cardsPerGame) })
    const t = await readOldAppExport([{ name: 'arena-coach-export-2026-12-01.zip', bytes: z }])
    // A concession at the mulligan prompt: no turns, no timeline.
    const synced = { id: 'old-1', matchId: 'old-1', deckId: 'deck-theorist', playedAt: '2026-11-30T20:12:00Z', won: true, opponentColors: ['R' as const], onPlay: true, turns: 0, endReason: 'Concede', eventId: 'Traditional_Ladder', sideboard: { in: ['Duress'], out: ['Shock'] } }
    const repo = new InMemoryDeckRepository([], [synced])
    await importOldApp(t, cards, repo)
    expect(repo.getMatch('old-1')[0]).toEqual({ ...synced, opponentCards: ['Lightning Strike'] })
  })
  it('says what to choose when the file isn’t the export', async () => {
    await expect(readOldAppExport([{ name: 'notes.json', bytes: new TextEncoder().encode('[]') }])).rejects.toThrow(/Export my data/)
  })
  it('reads the export’s CSV files (as downloaded, with a prefix) and counts what the old app counted', async () => {
    const enc = new TextEncoder()
    const gamesCsv = [
      'match_id,game_number,started_at,ended_at,format,event,event_name,match_type,deck_id,deck_name,opponent,on_play,won,end_reason,turns,my_turns,mulligans,opening_lands',
      // A Standard deck in Standard and Pioneer queues ("Play" doesn't name the format; the old app's label does).
      's1,1,2026-11-10T05:45:00Z,2026-11-10T05:48:00Z,Standard,Play,Standard Play,Bo1,deck-w,whites,12345,true,true,Concede,8,4,0,3',
      's2,1,2026-11-11T19:36:00Z,2026-11-11T19:37:00Z,Standard,Ladder,Standard Ranked,Bo1,deck-w,whites,"Rival, Esq.",false,false,Concede,7,3,0,3',
      'p1,1,2026-12-01T23:39:00Z,2026-12-01T23:41:00Z,Pioneer,Play,Pioneer Play,Bo1,deck-w,whites,Other,false,true,Game,10,5,1,2',
      // A Direct Challenge Bo3 the old app called "Unknown": the deck's format.
      'dc,1,2026-11-11T05:03:00Z,2026-11-11T05:06:00Z,Unknown,DirectGame,Direct Challenge Bo3,Bo3,deck-w,whites,Friend,false,false,Game,9,4,0,4',
      'dc,2,2026-11-11T05:07:00Z,2026-11-11T05:15:00Z,Unknown,DirectGame,Direct Challenge Bo3,Bo3,deck-w,whites,Friend,true,true,Concede,17,9,1,2',
      'dc,3,2026-11-11T05:17:00Z,2026-11-11T05:30:00Z,Unknown,DirectGame,Direct Challenge Bo3,Bo3,deck-w,whites,Friend,false,true,Concede,23,11,3,2',
      // A draft whose later games the old app kept no deck for.
      'q1,1,2026-11-10T04:35:00Z,2026-11-10T04:43:00Z,Limited,QuickDraft_BLB_20261107,Quick Draft BLB,Bo1,deck-q,Draft Deck,A,false,false,Concede,18,9,0,2',
      'q2,1,2026-11-10T05:28:00Z,2026-11-10T05:33:00Z,Limited,QuickDraft_BLB_20261107,Quick Draft BLB,Bo1,,Draft Deck,B,false,true,Concede,15,7,1,2',
      'q3,1,2026-11-10T05:33:00Z,2026-11-10T05:38:00Z,Limited,QuickDraft_BLB_20261107,Quick Draft BLB,Bo1,,Unnamed deck,C,true,true,Concede,14,7,0,3',
      // A draft with no deck at all: a deck of its own for the event.
      'f1,1,2026-11-20T05:21:00Z,2026-11-20T05:29:00Z,Limited,PickTwoDraft_FRA_20260929,Pick-Two draft FRA,Bo1,,Unnamed deck,D,,false,Concede,0,0,1,0',
    ].join('\r\n')
    const t = await readOldAppExport([{ name: 'a4bfbc4f-games.csv', bytes: enc.encode('\uFEFF' + gamesCsv) }])
    expect(t.games[1]).toMatchObject({ opponent: 'Rival, Esq.', won: false, turns: 7 })
    expect(t.games[0].opponent).toBe('12345')
    const repo = new InMemoryDeckRepository([], [])
    expect((await importOldApp(t, cards, repo)).added).toBe(10)
    const all = repo.allMatches()
    const fmt = (f: string) => record(all.filter((m) => gameFormat(m, (id) => repo.getDeck(id)) === f))
    expect(repo.getDeck('deck-w')!.format).toBe('Standard')
    expect(fmt('Standard')).toEqual({ wins: 2, losses: 1, draws: 0 }) // s1, s2 and the Direct Challenge (the deck's format)
    expect(fmt('Pioneer')).toEqual({ wins: 1, losses: 0, draws: 0 })
    expect(record(all.filter((m) => m.deckId === 'deck-w'))).toEqual({ wins: 3, losses: 1, draws: 0 })
    expect(record(all.filter((m) => m.deckId === 'deck-q'))).toEqual({ wins: 2, losses: 1, draws: 0 })
    expect(repo.getDeck('old-app:PickTwoDraft_FRA_20260929')).toMatchObject({ name: 'Pick-Two draft FRA deck', format: 'Limited' })
    expect(fmt('Limited')).toEqual({ wins: 2, losses: 2, draws: 0 })
    expect(record(all)).toEqual({ wins: 5, losses: 3, draws: 0 })
  })
  it('a mulligan to four reads as four (no floor at five)', () => {
    const { matches } = fromOldAppExport({ games: [{ match_id: 'm', game_number: 1, deck_id: 'd', won: true, mulligans: 3 }] }, cards)
    expect(matches[0].keptCards).toBe(4)
  })
  // The live app's export (app/lib/core/export/data_export.dart): `won` is "true won, false lost, empty
  // unknown", and a match's result is win/loss by decided games, a draw when they tie, and "unknown" when
  // none is decided; its win rate leaves draws and unknowns out. An empty `won` is never a loss here.
  it('a game with no result (won empty) is neither a win nor a loss, and a tie of decided games is a draw', () => {
    const row = (match_id: string, game_number: number, won?: boolean) => ({ match_id, game_number, deck_id: 'd', match_type: 'Bo3', ...(won == null ? {} : { won }) })
    const { matches } = fromOldAppExport({ games: [row('a', 1), row('b', 1, true), row('b', 2), row('c', 1, true), row('c', 2, false), row('c', 3)] }, cards)
    expect(matches.find((m) => m.id === 'a')).toMatchObject({ won: false, draw: true })
    expect(record(matches.filter((m) => m.matchId === 'b'))).toEqual({ wins: 1, losses: 0, draws: 0 }) // 1-0 with an unknown: a win
    expect(record(matches.filter((m) => m.matchId === 'c'))).toEqual({ wins: 0, losses: 0, draws: 1 }) // 1-1: a draw
    expect(record(matches).losses).toBe(0)
  })
  it('parses quoted CSV cells and leaves empty ones out', () => {
    expect(parseCsv('a,b,won\n"x ""y"", z",,true\n')).toEqual([{ a: 'x "y", z', won: true }])
  })
})
