import { describe, expect, it } from 'vitest'
import log from '../../../docs/BRAIN_LOG.md?raw'
import { BRAIN_ENTRIES, type BrainEntry } from './entries'
import { renderMarkdown, totals } from './brainLog'

const e = (verdict: BrainEntry['verdict'], low: number, high: number): BrainEntry =>
  ({ n: 1, when: 'x', part: 'p', kind: 'skill', what: 'w', verdict, change: '—', minutes: { low, high }, basis: 'b'.repeat(20) })

describe('brain log', () => {
  it('totals saved, lost and net as ranges', () => {
    const t = totals([e('helped', 10, 20), e('helped', 5, 15), e('missing', 3, 8), e('n/a', 0, 0)])
    expect(t.saved).toEqual({ low: 15, high: 35 })
    expect(t.lost).toEqual({ low: 3, high: 8 })
    expect(t.net).toEqual({ low: 15 - 8, high: 35 - 3 })
    expect(t.byVerdict).toEqual({ helped: 2, conflicted: 0, missing: 1, 'n/a': 1 })
  })
  it('every entry has an honest basis and a sane range', () => {
    BRAIN_ENTRIES.forEach((x, i) => {
      expect(x.n).toBe(i + 1)
      expect(x.basis.length).toBeGreaterThanOrEqual(20)
      expect(x.minutes.low).toBeLessThanOrEqual(x.minutes.high)
      if (x.verdict === 'n/a') expect(x.minutes).toEqual({ low: 0, high: 0 })
    })
  })
  it('docs/BRAIN_LOG.md is generated from the entries (run npm run brain-log)', () => {
    expect(log).toBe(renderMarkdown(BRAIN_ENTRIES))
  })
})
