import { describe, expect, it } from 'vitest'
import type { DeckSnapshot, MatchResult } from '../models'
import { MIN_VERSION_MATCHES, deckHistory, enoughToCompare } from './deckVersions'

const NAMES: Record<number, string> = { 1: 'Forest', 2: 'Bears', 3: 'Bolt', 4: 'Naturalize', 22: 'Bears' }
const nameOf = (id: number | string) => (typeof id === 'string' ? id : NAMES[id] ?? `Card #${id}`)

let t = 0
function match(id: string, won: boolean, list: DeckSnapshot | undefined, x: Partial<MatchResult> = {}): MatchResult {
  t++
  return { id, matchId: id, deckId: 'd', playedAt: new Date(Date.UTC(2026, 11, 1, 0, t)).toISOString(), won, opponentColors: [], turns: 6, gameNo: 1, ...(list ? { list } : {}), ...x }
}
const A: DeckSnapshot = { main: [[1, 24], [2, 36]], side: [[4, 3]] }
const B: DeckSnapshot = { main: [[1, 24], [2, 33], [3, 3]], side: [[4, 3]] }

describe('deckHistory', () => {
  it('one version while the list stays the same', () => {
    const h = deckHistory([match('a', true, A), match('b', false, A)], nameOf)
    expect(h.versions).toHaveLength(1)
    expect(h.versions[0]).toMatchObject({ n: 1, matchIds: ['a', 'b'], results: [true, false] })
    expect(h.changes).toEqual([])
  })

  it('a different list between two matches is a change: cards in and out by name, and each side’s results', () => {
    const h = deckHistory([match('a', true, A), match('b', false, A), match('c', true, B), match('d', true, B)], nameOf)
    expect(h.versions.map((v) => v.results)).toEqual([[true, false], [true, true]])
    expect(h.changes).toHaveLength(1)
    expect(h.changes[0].added).toEqual([{ name: 'Bolt', count: 3 }])
    expect(h.changes[0].removed).toEqual([{ name: 'Bears', count: 3 }])
    expect(h.changes[0].after.n).toBe(2)
  })

  it('moving a card between main deck and sideboard is no change (the 75 is the same), nor is another printing of a card', () => {
    const moved: DeckSnapshot = { main: [[1, 24], [2, 35], [4, 1]], side: [[4, 2], [22, 1]] }
    expect(deckHistory([match('a', true, A), match('b', true, moved)], nameOf).changes).toEqual([])
  })

  it('a game with no sideboard in the log compares main decks only, so missing data is not read as an edit', () => {
    const noSide: DeckSnapshot = { main: A.main }
    expect(deckHistory([match('a', true, A), match('b', true, noSide), match('c', true, A)], nameOf).changes).toEqual([])
  })

  it('only game 1 of a match counts, and the match result is the match’s, not the game’s', () => {
    const g1 = match('m', false, A, { bo: 'Bo3' })
    const g2 = { ...match('m-g2', true, undefined), matchId: 'm', gameNo: 2 as const, bo: 'Bo3' as const }
    const g3 = { ...match('m-g3', true, undefined), matchId: 'm', gameNo: 3 as const, bo: 'Bo3' as const }
    const h = deckHistory([g3, g1, g2], nameOf)
    expect(h.versions).toHaveLength(1)
    expect(h.versions[0].results).toEqual([true])
  })

  it('a drawn match counts as played but has no result', () => {
    const h = deckHistory([match('a', false, A, { draw: true })], nameOf)
    expect(h.versions[0]).toMatchObject({ matchIds: ['a'], results: [] })
  })

  it('Brawl: swapping the commander is a change, and the commander is not one of the cards', () => {
    const l1: DeckSnapshot = { main: [[1, 40], [2, 59], [3, 1]] }
    const h = deckHistory([match('a', true, l1, { commander: 'Bolt' }), match('b', true, { main: [[1, 40], [2, 59], [4, 1]] }, { commander: 'Naturalize' })], nameOf)
    expect(h.changes[0]).toMatchObject({ commanderFrom: 'Bolt', commanderTo: 'Naturalize', added: [], removed: [] })
  })

  it('Limited games and games saved without a list are left out', () => {
    const h = deckHistory([match('a', true, A, { format: 'Limited' }), match('b', true, undefined)], nameOf)
    expect(h.versions).toEqual([])
  })

  it('with `counted`, the versions stay as they are and only those matches’ results count', () => {
    const h = deckHistory([match('a', true, A), match('b', false, A), match('c', true, B)], nameOf, new Set(['b', 'c']))
    expect(h.versions.map((v) => [v.matchIds.length, v.results, v.counted])).toEqual([[2, [false], 1], [1, [true], 1]])
  })

  it(`win rates are compared only with ${MIN_VERSION_MATCHES} decided matches on each side`, () => {
    const games = [...'WLW'].map((r, i) => match(`a${i}`, r === 'W', A)).concat([...'WW'].map((r, i) => match(`b${i}`, r === 'W', B)))
    const short = deckHistory(games, nameOf).changes[0]
    expect(enoughToCompare(short)).toBe(false)
    const full = deckHistory([...games, match('b9', false, B)], nameOf).changes[0]
    expect(enoughToCompare(full)).toBe(true)
    expect(full.before.winRate).toBeCloseTo(2 / 3)
    expect(full.after.winRate).toBeCloseTo(2 / 3)
  })

  it('before and after are each side’s own results: 1 of 3 before, 3 of 3 after', () => {
    const games = [...'WLL'].map((r, i) => match(`x${i}`, r === 'W', A)).concat([...'WWW'].map((r, i) => match(`y${i}`, r === 'W', B)))
    const c = deckHistory(games, nameOf).changes[0]
    expect(c.before.winRate).toBeCloseTo(1 / 3)
    expect(c.after.winRate).toBe(1)
    expect(enoughToCompare(c)).toBe(true)
  })

  it('going back to an earlier list is a new version, not a return to the old one (as in the live app, which compares each match with the one before)', () => {
    const h = deckHistory([match('a', true, A), match('b', false, B), match('c', true, A)], nameOf)
    expect(h.versions.map((v) => [v.n, v.matchIds])).toEqual([[1, ['a']], [2, ['b']], [3, ['c']]])
    expect(h.changes[1].added).toEqual([{ name: 'Bears', count: 3 }])
    expect(h.changes[1].removed).toEqual([{ name: 'Bolt', count: 3 }])
  })

  it('orders matches by their time, not by the text of it', () => {
    // The same instants written with and without milliseconds, and in another zone: a string compare would misorder them.
    const at = (id: string, iso: string, list: typeof A) => ({ ...match(id, true, list), playedAt: iso })
    const h = deckHistory([at('late', '2026-12-01T12:00:00Z', B), at('early', '2026-12-01T13:30:00+02:00', A), at('mid', '2026-12-01T11:45:00.500Z', A)], nameOf)
    expect(h.versions.map((v) => v.matchIds)).toEqual([['early', 'mid'], ['late']])
  })

  it('counts the matches that carry no list (synced before lists were kept), Limited aside', () => {
    const h = deckHistory([match('old1', true, undefined), match('old2', false, undefined), match('lim', true, undefined, { format: 'Limited' }), match('a', true, A)], nameOf)
    expect(h.unlisted).toBe(2)
    expect(deckHistory([match('a', true, A)], nameOf).unlisted).toBe(0)
  })
})
