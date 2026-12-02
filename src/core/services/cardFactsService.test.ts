import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { expect, it } from 'vitest'
import { TAG, has } from '../draft/cardFacts'
import { BundledCardFactsService, InMemoryCardFactsService } from './cardFactsService'

const file = (name: string) => JSON.parse(readFileSync(resolve(import.meta.dirname, '../../../public/data', name), 'utf8'))

it('loads the bundled facts and sets once, and looks cards up by name', async () => {
  const asked: string[] = []
  const svc = new BundledCardFactsService({
    fetch: async (url) => {
      asked.push(url)
      return { ok: true, json: async () => file(url.split('/').pop()!) }
    },
  })
  expect(svc.facts('Lightning Strike')).toBeUndefined()
  let seen = 0
  svc.subscribe(() => seen++)
  await Promise.all([svc.load(), svc.load()])
  expect(asked.sort()).toEqual(['./data/facts.json', './data/sets.json'])
  expect(seen).toBe(1)
  expect(svc.builtAt()).toMatch(/^\d{4}-\d{2}-\d{2}$/)
  // Real cards: removal is found, a mythic is a mythic, stats are numbers.
  expect(has(svc.facts('Lightning Strike'), TAG.removal)).toBe(true)
  expect(svc.facts('Llanowar Elves')).toMatchObject({ rarity: 'common', power: 1, toughness: 1, full: true })
  expect(svc.sets().length).toBeGreaterThan(50)
  expect(svc.sets().every((s) => /^[A-Z0-9]{2,6}$/.test(s.code) && s.name)).toBe(true)
})

it('the bundled facts file holds no rules text: tags and numbers only', () => {
  const { cards } = file('facts.json') as { cards: Record<string, unknown[]> }
  const names = Object.keys(cards)
  expect(names.length).toBeGreaterThan(10_000)
  for (const n of names) {
    const row = cards[n]
    expect(typeof row[0] === 'number' && typeof row[1] === 'number' && row.length <= 5).toBe(true)
    // The only text is a short list of creature types a card rewards.
    if (row[4] != null) expect(String(row[4])).toMatch(/^[A-Za-z|]{1,60}$/)
  }
})

it('missing or broken files leave it empty and never throw', async () => {
  const svc = new BundledCardFactsService({ fetch: async () => { throw new Error('offline') } })
  await svc.load()
  expect(svc.facts('Shock')).toBeUndefined()
  expect(svc.builtAt()).toBeUndefined()
  expect(svc.sets()).toEqual([])
  const fake = new InMemoryCardFactsService({ cards: { Shock: [0, TAG.removal | TAG.text] }, sets: [{ code: 'FRA', name: 'Reality Fracture', released: '2026-10-02' }] })
  expect(fake.facts('Shock')?.full).toBe(true)
  expect(fake.setName('fra')).toBe('Reality Fracture')
})
