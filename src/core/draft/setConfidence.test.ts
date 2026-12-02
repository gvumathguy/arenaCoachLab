import { expect, it } from 'vitest'
import { setChoices, setConfidence, yourGamesIn } from './setConfidence'

// Local noon: the calendar day is the same in any time zone the tests run in.
const now = new Date(2026, 11, 2, 12)
const cards = (n: number, games: number | undefined, gih: number | null = 0.55) => Object.fromEntries(Array.from({ length: n }, (_, i) => [`Card ${i}`, { gih: gih ?? undefined, gihGames: games, ata: 5 }]))

it('a settled set with real results scores High; the factors add up to 100', () => {
  const c = setConfidence({ set: 'HOB', ratings: { cards: cards(200, 5000) }, released: '2026-08-14', factsBuiltAt: '2026-12-02', yourGames: 30, now })
  expect(c).toMatchObject({ results: 1, age: 1, cardData: 1, yours: 1, score: 100, level: 'High', ratedCards: 200, totalCards: 200, daysOut: 110 })
  expect(c.verdict).toBe('Picks should be reliable. The ratings rest on lots of real games.')
  expect(c.resultsLine).toBe('200 of 200 cards have game results (1000k card games).')
  expect(c.formatLine).toBe('Out 110 days. The format is well understood.')
  expect(c.yoursLine).toBe('You’ve played 30 matches of it.')
})

it('thin results count in proportion to the games behind each card', () => {
  const c = setConfidence({ set: 'FRA', ratings: { cards: cards(100, 500) }, released: '2026-11-11', factsBuiltAt: '2026-12-02', yourGames: 0, now })
  expect(c.results).toBeCloseTo(0.25, 5)
  expect(c.daysOut).toBe(21)
  expect(c.age).toBeCloseTo(0.5, 5)
  // 0.25×45 + 0.5×30 + 15 + 0 = 41.25
  expect(c.score).toBe(41)
  expect(c.level).toBe('Fair')
  expect(c.formatLine).toBe('Out 21 days. The format is mostly settled.')
})

it('pick order only, or no ratings at all, is an early estimate and says so', () => {
  const ata = setConfidence({ set: 'TRK', ratings: { cards: cards(300, undefined, null) }, released: '2026-11-25', factsBuiltAt: '2026-12-02', yourGames: 0, now })
  expect(ata.results).toBe(0)
  expect(ata.resultsLine).toMatch(/^Pick order only so far/)
  expect(ata.level).toBe('Early')
  expect(ata.verdict).toMatch(/^Treat picks as a rough guide/)
  const none = setConfidence({ set: 'NAU', released: '2027-02-05', factsBuiltAt: '2026-12-02', yourGames: 0, now, sealed: true })
  expect(none.resultsLine).toMatch(/^No game results for this set here yet/)
  expect(none.formatLine).toBe('Not out yet (65 days to go). Nobody has played it.')
  expect(none.cardData).toBe(0.5)
  expect(none.cardDataLine).toMatch(/newer than the card details/)
  expect(none.verdict).toMatch(/^Treat the suggested build as a starting point/)
})

it('a cube never goes past Fair', () => {
  const c = setConfidence({ set: 'special:Power Cube', cube: true, factsBuiltAt: '2026-12-02', yourGames: 40, now })
  expect(c.score).toBe(55)
  expect(c.level).toBe('Fair')
  expect(c.resultsLine).toMatch(/No game results for cubes/)
})

it('offers recent sets first, then Arena\'s cubes and what you drafted lately; every set under Any set', () => {
  const catalog = [
    { code: 'NAU', name: 'Nauctis', released: '2027-02-05' },
    { code: 'TRK', name: 'Star Trek', released: '2026-11-13' },
    { code: 'FRA', name: 'Reality Fracture', released: '2026-10-02' },
    { code: 'OLD', name: 'Old Set', released: '2021-01-01' },
  ]
  const runs = [
    { setName: 'OLD', startedAt: '2026-11-30T10:00:00Z' },
    { setName: 'Chromatic Cube', startedAt: '2026-11-20T10:00:00Z' },
  ]
  const { featured, all } = setChoices(catalog, runs, now)
  expect(featured.map((c) => c.code)).toEqual(['TRK', 'FRA', 'special:Arena Cube', 'special:Power Cube', 'OLD', 'special:Chromatic Cube'])
  expect(all.map((c) => c.code)).toEqual(['TRK', 'FRA', 'OLD', 'special:Chromatic Cube', 'special:Arena Cube', 'special:Power Cube'])
  expect(featured.find((c) => c.code === 'special:Chromatic Cube')).toMatchObject({ name: 'Chromatic Cube', cube: true })
  expect(yourGamesIn('OLD', [{ setName: 'OLD', wins: 3, losses: 2 }, { setName: 'FRA', wins: 7, losses: 0 }])).toBe(5)
  expect(yourGamesIn('special:Power Cube', [{ setName: 'Power Cube', wins: 1, losses: 3 }])).toBe(4)
})
