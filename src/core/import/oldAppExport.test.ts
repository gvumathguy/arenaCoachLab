import { describe, expect, it } from 'vitest'
import { InMemoryCardService } from '../services/cardService'
import { InMemoryDeckRepository } from '../services/deckRepository'
import { importOldApp, readOldAppExport } from './oldAppExport'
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
    expect(repo.getDeck('deck-theorist')).toMatchObject({ name: 'The Theorist', format: 'Pioneer', colors: ['U'] })
    expect(repo.getDeck('deck-theorist')!.cards[0]).toMatchObject({ name: 'Jace Beleren', count: 4 })
    expect(repo.allMatches().find((m) => m.id === 'synced-1')!.timeline).toBeDefined()
    // Importing again adds nothing.
    expect((await importOldApp(t, cards, repo)).added).toBe(0)
  })
  it('says what to choose when the file isn’t the export', async () => {
    await expect(readOldAppExport([{ name: 'notes.json', bytes: new TextEncoder().encode('[]') }])).rejects.toThrow(/Export my data/)
  })
})
