import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { expect, it } from 'vitest'
import { hashSeed } from '../rand'
import { COMBOS, GUILDS, THEMES } from './deckStrategyCatalog'

// The catalog is built from the live app's deck_strategy.dart by `npm run deck-catalog`.
// These pin what the last build produced: a hand edit, or a rebuild from a changed catalog, shows here.
it('holds the live app’s themes, combos and colour names as last built', () => {
  expect(THEMES.map((t) => [t.id, t.label, t.enablers.length, t.payoffs.length])).toEqual([
    ['graveyard', 'graveyard', 21, 36], ['sacrifice', 'sacrifice', 15, 13], ['landfall', 'landfall', 15, 22], ['spells', 'spells', 0, 23],
    ['tokens', 'tokens', 0, 14], ['equipment', 'equipment', 18, 0], ['mana', 'ramp', 52, 4],
  ])
  expect(COMBOS).toHaveLength(21)
  expect(COMBOS.every((c) => c.length === 2)).toBe(true)
  expect(Object.keys(GUILDS)).toHaveLength(25)
  expect(GUILDS.BG).toBe('Golgari')
  expect(THEMES.every((t) => t.support.length > 10)).toBe(true)
})

it('is the file the build script wrote (not edited by hand since)', () => {
  const text = readFileSync(join(__dirname, 'deckStrategyCatalog.ts'), 'utf8')
  expect(text).toContain('Built by scripts/build-deck-catalog.mts')
  expect(hashSeed(JSON.stringify([THEMES, COMBOS, GUILDS]))).toBe(2171165678)
})
