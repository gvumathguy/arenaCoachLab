import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { classifyOpponent, type ArchetypeIndex } from '../analysis/archetypes'
import { STYLES } from '../deckType'
import { DEMO_OPPONENTS } from './opponents'
import type { Format } from '../models'

// The file `npm run archetypes` writes (read from disk: the app fetches it at runtime).
const file = JSON.parse(readFileSync(join(__dirname, '../../../public/data/archetypes.json'), 'utf8')) as ArchetypeIndex

describe('public/data/archetypes.json', () => {
  it('has names, colors, a style and signature cards for each Arena format, and no Limited', () => {
    expect(file.source).toBe('MTGTop8')
    expect(Object.keys(file.formats).sort()).toEqual(['Historic', 'Pioneer', 'Standard'])
    // Historic may be empty: MTGTop8 has had too few recent Historic events.
    expect(file.formats.Standard!.length).toBeGreaterThan(5)
    expect(file.formats.Pioneer!.length).toBeGreaterThan(5)
    for (const list of Object.values(file.formats)) {
      for (const a of list!) {
        expect(a.name.length).toBeGreaterThan(0)
        expect(a.cards.length).toBeGreaterThanOrEqual(3)
        expect(a.cards.length).toBeLessThanOrEqual(16)
        for (const c of a.colors) expect('WUBRG').toContain(c)
        if (a.style !== null) expect(STYLES).toContain(a.style)
      }
    }
  })

  // Fails after `npm run archetypes` drops one of them: pick another in src/core/data/opponents.ts.
  it('names the demo opponents (copied from it) when they show their signature cards', () => {
    for (const [format, list] of Object.entries(DEMO_OPPONENTS) as [Format, NonNullable<(typeof DEMO_OPPONENTS)[Format]>][]) {
      for (const a of list) {
        // Any two of its cards are enough (the demo shows two to four).
        for (let i = 0; i < a.cards.length; i++) for (let j = i + 1; j < a.cards.length; j++) expect(classifyOpponent([a.cards[i], a.cards[j]], format, file, a.colors)?.name, `${format}: ${a.name} (${a.cards[i]} + ${a.cards[j]})`).toBe(a.name)
      }
    }
  })
})
