import { describe, expect, it } from 'vitest'
import landing from '../../index.html?raw'

// Every stylesheet and component, as text, so a leftover colour name fails the test.
const files = import.meta.glob(['../**/*.css', '../**/*.tsx'], { query: '?raw', import: 'default', eager: true }) as Record<string, string>

describe('palette', () => {
  it('has no espresso or crema left', () => {
    const hits = Object.entries({ ...files, 'index.html': landing }).filter(([, text]) => /espresso|crema/i.test(text)).map(([f]) => f)
    expect(hits).toEqual([])
  })
})
