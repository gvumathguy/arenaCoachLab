import { describe, expect, it } from 'vitest'
import { FIXTURE_DECKS } from './fixtures'
import type { MatchResult } from './models'
import { dateSpan, EXPORT_COLUMNS, exportRows, fileSize, toCsv, toJson } from './export'

const g: MatchResult = { id: 'x', deckId: 'ember-rush', playedAt: '2026-11-20T10:00:00Z', won: true, opponentColors: ['R'], onPlay: true, turns: 8, bo: 'Bo3', gameNo: 2, minutes: 11.5, opponentArchetype: 'Red, "fast" decks' }

describe('export', () => {
  it('writes a CSV header and one row per game, quoting commas and quotes', () => {
    const csv = toCsv([g], FIXTURE_DECKS)
    const [head, row] = csv.trim().split('\n')
    expect(head).toBe('date,deck,format,event,bo,game,result,score,play,opponent,opponent_archetype,opponent_deck_type,turns,minutes')
    // A label with no type under it is the generic type (demo data): not an archetype name.
    expect(row).toBe('2026-11-20,Ember Rush,Standard,,Bo3,2,win,,play,,,"Red, ""fast"" decks",8,11.5')
  })
  it('keeps a spreadsheet from running a cell as a formula (screen names come from the log)', () => {
    const evil = (opponentName: string) => toCsv([{ ...g, opponentName, opponentArchetype: undefined }], FIXTURE_DECKS).trim().split('\n')[1]
    expect(evil('=HYPERLINK("http://x","y")#1234')).toContain(',"\'=HYPERLINK(""http://x"",""y"")#1234",')
    for (const start of ['+', '-', '@', '\t', '\r']) expect(evil(`${start}cmd`)).toContain(`,'${start}cmd,`)
    // Numbers stay numbers, ordinary names stay as they are.
    expect(evil('Rival#1')).toContain(',Rival#1,,Mono-Red,8,11.5')
  })
  it('writes JSON that parses back', () => {
    const parsed = JSON.parse(toJson([g], FIXTURE_DECKS))
    expect(parsed).toHaveLength(1)
    expect(parsed[0]).toMatchObject({ deck: 'Ember Rush', result: 'win', turns: 8 })
  })
})

describe('export preview helpers', () => {
  it('gives the rows behind the file, with the column names', () => {
    expect(EXPORT_COLUMNS).toHaveLength(14)
    expect(exportRows([g], FIXTURE_DECKS)[0]).toMatchObject({ date: '2026-11-20', deck: 'Ember Rush', result: 'win', play: 'play', turns: 8 })
  })
  it('says a file size the way a person would', () => {
    expect(fileSize(0)).toBe('0 KB')
    expect(fileSize(300)).toBe('1 KB')
    expect(fileSize(48_900)).toBe('48 KB')
    expect(fileSize(1024 * 1024 * 2.46)).toBe('2.5 MB')
  })
  it('says the first and last day of the games', () => {
    expect(dateSpan([])).toBe('')
    expect(dateSpan([g])).toBe('Nov 20')
    expect(dateSpan([{ ...g, playedAt: '2026-09-01T12:00:00Z' }, g, { ...g, playedAt: '2026-11-27T12:00:00Z' }])).toBe('Sep 1 – Nov 27')
  })
})

describe('backup', () => {
  it('round-trips decks and games and rejects other files', async () => {
    const { toBackup, fromBackup } = await import('./export')
    const { FIXTURE_DECKS, FIXTURE_MATCHES } = await import('./fixtures')
    const back = fromBackup(toBackup(FIXTURE_DECKS, FIXTURE_MATCHES))
    expect(back.decks).toHaveLength(FIXTURE_DECKS.length)
    expect(back.matches).toHaveLength(FIXTURE_MATCHES.length)
    expect(() => fromBackup('nope')).toThrow(/not JSON/)
    expect(() => fromBackup('{"app":"other"}')).toThrow(/isn’t an Arena Coach backup/)
    const orphan = JSON.parse(toBackup([], FIXTURE_MATCHES.slice(0, 2)))
    expect(fromBackup(JSON.stringify(orphan)).matches).toEqual([])
  })
})
