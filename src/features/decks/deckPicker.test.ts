import { describe, expect, it } from 'vitest'
import type { Deck, Format } from '../../core/models'
import { effectiveFormat, formatCounts, inFormat, searchGrouped } from './deckPicker'

const deck = (id: string, name: string, format: Format): Deck => ({ id, name, format, colors: [], cards: [] })
const ember = deck('ember', 'Ember Rush', 'Standard')
const root = deck('root', 'Rootrot Midrange', 'Standard')
const prism = deck('prism', 'Prism Court', 'Historic')
const draft = deck('draft', 'Clockwork Draft', 'Limited')
const decks = [ember, prism, root, draft]

describe('deck picker', () => {
  it('counts decks per format, in picker order, skipping empty formats', () => {
    expect(formatCounts(decks)).toEqual([
      { format: 'Standard', count: 2 },
      { format: 'Historic', count: 1 },
      { format: 'Limited', count: 1 },
    ])
  })

  it('treats a missing or unknown format as All', () => {
    expect(effectiveFormat(null, ember)).toBe('All')
    expect(effectiveFormat('All', ember)).toBe('All')
    expect(effectiveFormat('Pauper', ember)).toBe('All')
  })

  it('follows the open deck when the format names another one', () => {
    expect(effectiveFormat('Historic', ember)).toBe('Standard')
    expect(effectiveFormat('Standard', ember)).toBe('Standard')
  })

  it('filters by format', () => {
    expect(inFormat(decks, 'All')).toHaveLength(4)
    expect(inFormat(decks, 'Historic')).toEqual([prism])
  })

  it('searches names, trimmed and in any case, grouped by format', () => {
    expect(searchGrouped(decks, '  EMB ')).toEqual([{ format: 'Standard', decks: [ember] }])
    expect(searchGrouped(decks, '')).toEqual([
      { format: 'Standard', decks: [ember, root] },
      { format: 'Historic', decks: [prism] },
      { format: 'Limited', decks: [draft] },
    ])
    expect(searchGrouped(decks, 'zzz')).toEqual([])
  })
})
