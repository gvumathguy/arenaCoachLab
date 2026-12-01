import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { mergeLogs, parseLog, readableDeckName } from './mtgaLogParser'
import { classifyEvent } from './eventFormat'
import { timestampFromEpoch, timestampFromLine } from './logTimestamp'
import { JsonBlockScanner } from './jsonBlockScanner'

const fixture = (name: string) => readFileSync(join(__dirname, 'fixtures', name), 'utf8')
const mainCount = (d: { mainboard: { count: number }[] }) => d.mainboard.reduce((s, c) => s + c.count, 0)

describe('full log (ported from the live app)', () => {
  const log = parseLog(fixture('player_full.log'))

  it('detects detailed logs and the local player', () => {
    expect(log.detailedLogsEnabled).toBe(true)
    expect(log.playerId).toBe('USERID-LOCAL-1')
    expect(log.playerName).toBe('TestPlayer#12345')
    expect(log.linesRead).toBeGreaterThan(500)
  })

  it('extracts decks from StartHook, GetDeckLists and courses', () => {
    expect(Object.keys(log.decks)).toEqual(expect.arrayContaining(['deck-red', 'deck-wu', 'deck-precon', 'deck-legacy', 'deck-draft']))
    expect(log.decks['deck-ghost']).toBeUndefined()
    const wu = log.decks['deck-wu']
    expect(wu.name).toBe('Azorius Control')
    expect(wu.format).toBe('Standard')
    expect(mainCount(wu)).toBe(60)
    expect(wu.mainboard[0]).toEqual({ grpId: 80000, count: 12 })
    expect(log.decks['deck-draft'].format).toBe('Limited')
  })

  it('reads legacy flat lists and multi-line JSON with braces in strings', () => {
    const d = log.decks['deck-legacy']
    expect(d.name).toBe('Old {Brace} Deck "quoted"')
    expect(d.format).toBe('Historic')
    expect(d.mainboard).toEqual([
      { grpId: 90001, count: 4 },
      { grpId: 90002, count: 4 },
      { grpId: 90003, count: 36 },
      { grpId: 90004, count: 16 },
    ])
    expect(d.sideboard).toEqual([{ grpId: 90005, count: 2 }])
  })

  it('lets DeckUpsertDeckV2 override the older list', () => {
    const red = log.decks['deck-red']
    expect(red.name).toBe('Mono Red Aggro v2')
    const ids = red.mainboard.map((c) => c.grpId)
    expect(ids).toContain(87011)
    expect(ids).not.toContain(87010)
    expect(red.sideboard).toEqual([{ grpId: 87020, count: 3 }])
    expect(mainCount(red)).toBe(60)
  })

  it('makes precon names readable and marks them Arena-provided', () => {
    expect(log.decks['deck-precon'].name).toBe('EPP BG Elves (Precon)')
  })

  it('reports only completed matches', () => {
    expect(log.matches.map((m) => m.matchId)).toEqual(['match-0001-win', 'match-0002-loss', 'match-0003-draw'])
  })

  it('reads a Bo3 2-1 win', () => {
    const m = log.matches[0]
    expect(m).toMatchObject({ outcome: 'win', gameWins: 2, gameLosses: 1, opponentName: 'Opponent One', eventId: 'Traditional_Ladder', deckId: 'deck-red', deckName: 'Mono Red Aggro v2', onPlay: true })
    expect(m.startedAt).toBe(new Date(1762196760000).toISOString())
    expect(m.endedAt).toBe(new Date(1762199100000).toISOString())
  })

  it('reads a Bo1 loss on the draw through the course deck', () => {
    expect(log.matches[1]).toMatchObject({ outcome: 'loss', gameWins: 0, gameLosses: 1, deckId: 'deck-wu', opponentName: 'Opponent Two', onPlay: false })
  })

  it('falls back to the last upserted deck for a draw', () => {
    const m = log.matches[2]
    expect(m).toMatchObject({ outcome: 'draw', deckId: 'deck-precon', deckName: 'EPP BG Elves (Precon)' })
    expect(m.onPlay).toBeUndefined()
  })

  it('handles CRLF line endings the same', () => {
    const crlf = parseLog(fixture('player_full.log').replace(/\n/g, '\r\n'))
    expect(crlf.matches.map((m) => m.matchId)).toEqual(log.matches.map((m) => m.matchId))
  })
})

it('sees Detailed Logs off', () => {
  const log = parseLog(fixture('player_no_detailed.log'))
  expect(log.detailedLogsEnabled).toBe(false)
  expect(log.decks).toEqual({})
  expect(log.matches).toEqual([])
})

it('never throws on empty or garbage input', () => {
  expect(parseLog('').matches).toEqual([])
  expect(() => parseLog('{{{{ "a": [ \n ==> nope {"x": }}}}')).not.toThrow()
})

it('merges Player-prev.log and Player.log, later winning', () => {
  const prev = parseLog(fixture('player_prev.log'))
  const cur = parseLog(fixture('player_full.log'))
  expect(prev.matches.find((m) => m.matchId === 'match-0001-win')?.outcome).toBe('loss')
  const merged = mergeLogs([prev, cur])
  expect(merged.matches.map((m) => m.matchId)).toEqual(['match-0000-old', 'match-0001-win', 'match-0002-loss', 'match-0003-draw'])
  expect(merged.matches[1].outcome).toBe('win')
  expect(merged.decks['deck-old']).toBeDefined()
  expect(merged.linesRead).toBe(prev.linesRead + cur.linesRead)
  expect(merged.detailedLogsEnabled).toBe(true)
})

it('readable deck names', () => {
  expect(readableDeckName('?=?Loc/Decks/Precon/Precon_EPP_BG_Elves')).toBe('EPP BG Elves (Precon)')
  expect(readableDeckName('  My Deck ')).toBe('My Deck')
})

it('timestamps in several locales and epoch forms', () => {
  expect(timestampFromLine('[UnityCrossThreadLogger]1/23/2025 6:41:30 PM')?.getHours()).toBe(18)
  expect(timestampFromLine('23.01.2025 18:41:30')?.getDate()).toBe(23)
  expect(timestampFromLine('2025-01-23 18:41:30')?.getMonth()).toBe(0)
  expect(timestampFromLine('hello')).toBeNull()
  expect(timestampFromEpoch(1762196760000)?.toISOString()).toBe('2025-11-03T19:06:00.000Z')
  expect(timestampFromEpoch(1762196760)?.toISOString()).toBe('2025-11-03T19:06:00.000Z')
  expect(timestampFromEpoch(5)).toBeNull()
})

it('classifies Arena event ids', () => {
  expect(classifyEvent('PremierDraft_DSK_20240924')).toMatchObject({ format: 'Limited', setCode: 'DSK', limitedPool: true })
  expect(classifyEvent('Traditional_Ladder')).toMatchObject({ format: 'Standard', bo: 'Bo3', ranked: true })
  expect(classifyEvent('Explorer_Ladder')).toMatchObject({ format: 'Explorer', ranked: true })
  expect(classifyEvent('Play_Brawl_Historic').format).toBe('Brawl')
  expect(classifyEvent('Play', { deckFormat: 'Historic' }).format).toBe('Historic')
})

it('scanner joins a block across lines and ignores braces in strings', () => {
  const s = new JsonBlockScanner()
  expect(s.feed('x {"a": "}{",')).toEqual([])
  expect(s.inBlock).toBe(true)
  expect(s.feed(' "b": 1} tail {"c":2}')).toEqual(['{"a": "}{",\n "b": 1}', '{"c":2}'])
})
