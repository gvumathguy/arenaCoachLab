import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { mergeLogs, parseLog } from './mtgaLogParser'
import { InMemoryDeckRepository, goneFromArena } from '../services/deckRepository'
import type { Deck } from '../models'

const fixture = (n: string) => readFileSync(join(__dirname, 'fixtures', n), 'utf8')
const req = (name: string, body: unknown) => `[UnityCrossThreadLogger]==> ${name} ${JSON.stringify({ id: 'r1', request: JSON.stringify(body) })}`
const startHook = (ids: string[]) => [
  '[UnityCrossThreadLogger]<== StartHook(00000000-0000-4000-8000-000000000001)',
  JSON.stringify({ DeckSummaries: ids.map((id) => ({ DeckId: id, Name: id, Attributes: [{ name: 'Format', value: 'Standard' }] })) }),
].join('\n')
const upsert = (id: string) => `[UnityCrossThreadLogger]==> Deck_UpsertDeckV2 ${JSON.stringify({ id: 'u', request: JSON.stringify({ Summary: { DeckId: id, Name: id }, Deck: { MainDeck: [{ cardId: 1, quantity: 60 }] } }) })}`

describe('parser: which decks exist and which were deleted', () => {
  it('a login list that also carries the rank still lists every deck (not only the ones played later)', () => {
    const hook = [
      '[UnityCrossThreadLogger]<== StartHook(00000000-0000-4000-8000-000000000001)',
      JSON.stringify({
        DeckSummaries: ['reds', 'test', 'blacks', 'pnr'].map((id) => ({ DeckId: id, Name: id, Attributes: [{ name: 'Format', value: 'Standard' }] })),
        constructedClass: 'Gold', constructedLevel: 2, limitedClass: 'Silver', limitedLevel: 1,
      }),
    ].join('\n')
    const log = parseLog([hook, upsert('pnr')].join('\n'))
    expect(new Set(log.allDeckIds)).toEqual(new Set(['reds', 'test', 'blacks', 'pnr']))
    expect(Object.keys(log.decks)).toEqual(expect.arrayContaining(['reds', 'test', 'blacks']))
  })
  it('Arena’s newer deck saves (DeckUpsertDeckV3, sent as a request) add the deck', () => {
    const v3 = `[UnityCrossThreadLogger]==> DeckUpsertDeckV3 ${JSON.stringify({ id: 'c5', request: JSON.stringify({ Summary: { DeckId: 'reds-id', Mana: '', Name: 'reds', Attributes: [{ name: 'Version', value: '11' }, { name: 'Format', value: 'Standard' }] }, Deck: { MainDeck: [{ cardId: 1, quantity: 60 }], Sideboard: [] } }) })}`
    const log = parseLog(v3)
    expect(log.decks['reds-id']).toMatchObject({ name: 'reds', format: 'Standard' })
    expect(log.decks['reds-id'].mainboard.length).toBe(1)
  })
  it('takes the login list as every deck, adds decks made later, and notes deletions', () => {
    const log = parseLog([startHook(['a', 'b', 'c']), upsert('d'), req('Deck_DeleteDeck', { DeckId: 'b' })].join('\n'))
    expect(log.allDeckIds?.sort()).toEqual(['a', 'c', 'd'])
    expect(log.deletedDeckIds).toEqual(['b'])
  })

  it('a log without a login list says nothing about missing decks', () => {
    const log = parseLog(upsert('d'))
    expect(log.allDeckIds).toBeUndefined()
    expect(log.deletedDeckIds).toEqual([])
  })

  it('the live app test log has a login list that includes its decks', () => {
    const log = parseLog(fixture('player_full.log'))
    expect(log.allDeckIds).toEqual(expect.arrayContaining(['deck-red', 'deck-wu']))
  })

  it('merging logs: the newest login list wins, and a deck seen again is not deleted', () => {
    const prev = parseLog([startHook(['a', 'b']), req('Deck_DeleteDeck', { DeckId: 'a' })].join('\n'))
    const cur = parseLog(upsert('a'))
    const m = mergeLogs([prev, cur])
    expect(m.deletedDeckIds).toEqual([])
    expect(m.allDeckIds?.sort()).toEqual(['a', 'b'])
  })
})

describe('import: deleted Arena decks leave Decks, their games stay', () => {
  const deck = (id: string, extra: Partial<Deck> = {}): Deck => ({ id, name: id, format: 'Standard', colors: [], cards: [], source: 'arena', ...extra })
  const game = (id: string, deckId: string) => ({ id, deckId, playedAt: '2026-11-01T00:00:00Z', won: true, opponentColors: [], onPlay: true, turns: 0 })

  it('hides a deck missing from the login list or deleted, keeps its games, and leaves demo decks alone', () => {
    const repo = new InMemoryDeckRepository([deck('a'), deck('b'), deck('c'), { ...deck('demo'), source: undefined }], [game('g1', 'b')])
    repo.importData({ decks: [], matches: [], allDeckIds: ['a', 'c'], deletedDeckIds: ['c'] })
    expect(repo.getDeck('a')?.hidden).toBeUndefined()
    expect(repo.getDeck('b')).toMatchObject({ hidden: true, deletedInArena: true })
    expect(repo.getDeck('c')).toMatchObject({ hidden: true, deletedInArena: true })
    expect(repo.getDeck('demo')?.hidden).toBeUndefined()
    expect(repo.matchesFor('b')).toHaveLength(1)
  })

  it('a later Sync without a login list does not bring it back; one listing it again does', () => {
    const repo = new InMemoryDeckRepository([deck('b', { hidden: true, deletedInArena: true })], [])
    repo.importData({ decks: [], matches: [] })
    expect(repo.getDeck('b')?.deletedInArena).toBe(true)
    repo.importData({ decks: [], matches: [], allDeckIds: ['b'] })
    expect(repo.getDeck('b')?.deletedInArena).toBeUndefined()
    expect(repo.getDeck('b')?.hidden).toBeUndefined()
  })

  it('goneFromArena only ever judges Arena decks', () => {
    expect(goneFromArena({ ...deck('x'), source: undefined }, { decks: [], matches: [], allDeckIds: [] })).toBe(false)
    expect(goneFromArena(deck('x'), { decks: [], matches: [], allDeckIds: [] })).toBe(true)
  })
})
