import { expect, it } from 'vitest'
import { manaValueOf, parseManaCost } from './manaCost'
import { demoCost } from '../fixtures'

it('parses printed costs, front face only', () => {
  expect(parseManaCost('{2}{W}{W}')).toEqual([{ kind: 'generic', text: '2' }, { kind: 'colored', colors: ['W'], phyrexian: false }, { kind: 'colored', colors: ['W'], phyrexian: false }])
  expect(parseManaCost('{X}{G/W}{B/P}')).toEqual([{ kind: 'generic', text: 'X' }, { kind: 'colored', colors: ['G', 'W'], phyrexian: false }, { kind: 'colored', colors: ['B'], phyrexian: true }])
  expect(parseManaCost('{2/R}{C/W}{C}')).toEqual([{ kind: 'split', text: '2', color: 'R' }, { kind: 'split', text: 'C', color: 'W' }, { kind: 'generic', text: 'C' }])
  expect(parseManaCost('{1}{W}{B} // {1}{W/B}')).toHaveLength(3)
  expect(parseManaCost(undefined)).toEqual([])
})

it('counts mana value like the card', () => {
  expect(manaValueOf('{2}{W}{W}')).toBe(4)
  expect(manaValueOf('{X}{R}')).toBe(1)
  expect(manaValueOf('{2/W}{G/U}')).toBe(3)
})

it('gives invented demo cards a stable cost and lands none', () => {
  const c = { name: 'Ember Whelp', count: 4, colors: ['R' as const], type: 'creature' as const }
  expect(demoCost(c)).toBe(demoCost(c))
  expect(manaValueOf(demoCost(c))).toBeGreaterThanOrEqual(1)
  expect(demoCost({ ...c, type: 'land' })).toBeUndefined()
})
