import { describe, expect, it } from 'vitest'
import { earlyLine, flagGap, flagMulligan, flagRate, judgeRate, MIN, pickFlags, rateStrength, recordFlags, whyLine, wilson, Z80 } from './highlight'

describe('wilson', () => {
  it('matches the 80% interval worked out by hand', () => {
    const [lo, hi] = wilson(30, 45)
    expect(lo).toBeCloseTo(0.572, 3)
    expect(hi).toBeGreaterThan(0.667)
    expect(Z80).toBe(1.2816)
  })
  it('stays inside 0..1 and is empty-safe', () => {
    expect(wilson(0, 0)).toEqual([0, 1])
    const [lo, hi] = wilson(5, 5)
    expect(hi).toBeLessThanOrEqual(1)
    expect(lo).toBeGreaterThan(0)
    expect(wilson(0, 10)[0]).toBeCloseTo(0, 10)
  })
})

describe('flagRate', () => {
  it('flags the spec examples', () => {
    expect(flagRate(30, 45, MIN.deck)).toBe('standout') // Gilded Bastion, low end 57.2%
    expect(flagRate(18, 45, MIN.deck)).toBe('weak') // Thornwake Ramp, high end 49.6%
    expect(flagRate(14, 21, MIN.deck)).toBe('standout') // Skyforge Draft, low end 52.7%
    expect(flagRate(2, 8, MIN.matchup)).toBe('weak') // Orzhov Control, high end 47.6%
    expect(flagRate(7, 8, MIN.matchup)).toBe('standout') // Mono Green Aggro, low end 66.0%
  })
  it('never flags below the minimum sample', () => {
    expect(flagRate(5, 5, MIN.card)).toBeNull()
    expect(flagRate(2, 10, MIN.deck)).toBeNull() // Prism Court 2–8
    expect(flagRate(19, 19, 20)).toBeNull()
    expect(flagRate(20, 20, 20)).toBe('standout')
    expect(flagRate(0, 7, MIN.matchup)).toBeNull()
    expect(flagRate(0, 8, MIN.matchup)).toBe('weak')
  })
  it('needs the 55/45 gap as well as the interval', () => {
    expect(flagRate(210, 400, 20)).toBeNull() // 52.5%: interval clears 50% but under 55%
    expect(flagRate(190, 400, 20)).toBeNull() // 47.5%
    expect(flagRate(220, 400, 20)).toBe('standout') // exactly 55%
    expect(flagRate(180, 400, 20)).toBe('weak') // exactly 45%
  })
  it('needs the interval as well as the gap', () => {
    // 60% over 20: low end ≈ 45.6%, not clear of even.
    expect(flagRate(12, 20, 20)).toBeNull()
    // 40% over 20: high end ≈ 54.4%.
    expect(flagRate(8, 20, 20)).toBeNull()
    // The boundary over 20: 13 (65%) clears, 12 (60%) does not; 7 (35%) is weak, 8 (40%) is not.
    expect(wilson(13, 20)[0]).toBeGreaterThan(0.5)
    expect(wilson(12, 20)[0]).toBeLessThan(0.5)
    expect(flagRate(13, 20, 20)).toBe('standout')
    expect(flagRate(7, 20, 20)).toBe('weak')
  })
})

describe('judgeRate', () => {
  it('says how far along an early sample is', () => {
    expect(judgeRate(2, 10, 20)).toEqual({ flag: null, strength: 0, early: 'Early · 10 of 20' })
    expect(judgeRate(0, 0, 20).early).toBeNull() // nothing played: nothing to say
    expect(judgeRate(30, 45, 20).early).toBeNull()
    expect(judgeRate(30, 45, 20).flag).toBe('standout')
    expect(judgeRate(30, 45, 20).strength).toBeCloseTo(0.072, 3)
  })
  it('earlyLine', () => expect(earlyLine(10, 20)).toBe('Early · 10 of 20'))
})

describe('rateStrength', () => {
  it('is the bound’s distance from even', () => {
    expect(rateStrength(30, 45)).toBeCloseTo(wilson(30, 45)[0] - 0.5, 6)
    expect(rateStrength(18, 45)).toBeCloseTo(0.5 - wilson(18, 45)[1], 6)
    expect(rateStrength(0, 0)).toBe(0)
  })
})

describe('pickFlags', () => {
  const items = [
    { id: 'gilded', k: 30, n: 45 },
    { id: 'skyforge', k: 14, n: 21 },
    { id: 'thorn', k: 18, n: 45 },
    { id: 'worse', k: 10, n: 45 },
    { id: 'even', k: 23, n: 45 },
    { id: 'prism', k: 2, n: 10 },
  ]
  it('keeps at most one standout and one needs work, the strongest', () => {
    const m = pickFlags(items, (x) => flagRate(x.k, x.n, 20), (x) => rateStrength(x.k, x.n))
    expect([...m.values()].filter((f) => f === 'standout')).toHaveLength(1)
    expect([...m.values()].filter((f) => f === 'weak')).toHaveLength(1)
    expect(m.get(items[0])).toBe('standout')
    expect(m.get(items[1])).toBeNull()
    expect(m.get(items[3])).toBe('weak') // 22% beats Thornwake's 40%
    expect(m.get(items[2])).toBeNull()
    expect(m.get(items[5])).toBeNull()
  })
  it('returns no flags for no items', () => {
    expect(pickFlags([], () => 'standout', () => 1).size).toBe(0)
  })
})

describe('recordFlags', () => {
  it('flags records by decided matches, one of each', () => {
    const rs = [{ wins: 30, losses: 15 }, { wins: 14, losses: 7 }, { wins: 18, losses: 27 }, { wins: 2, losses: 8 }]
    const m = recordFlags(rs, (r) => r, MIN.deck)
    expect(rs.map((r) => m.get(r))).toEqual(['standout', null, 'weak', null])
  })
})

describe('flagGap', () => {
  it('marks the lower side only with 15 a side, no overlap and a 10-point gap', () => {
    expect(flagGap({ k: 30, n: 40 }, { k: 12, n: 40 })).toEqual({ a: null, b: 'weak' })
    expect(flagGap({ k: 12, n: 40 }, { k: 30, n: 40 })).toEqual({ a: 'weak', b: null })
  })
  it('needs 15 games a side', () => {
    expect(flagGap({ k: 14, n: 14 }, { k: 0, n: 14 })).toEqual({ a: null, b: null })
    expect(flagGap({ k: 15, n: 15 }, { k: 0, n: 15 })).toEqual({ a: null, b: 'weak' })
  })
  it('needs the intervals apart', () => {
    // 60% vs 45% over 20 each: 15 points but the intervals overlap.
    expect(flagGap({ k: 12, n: 20 }, { k: 9, n: 20 })).toEqual({ a: null, b: null })
  })
  it('needs a 10-point gap', () => {
    // Huge samples, intervals apart, but only 5 points.
    expect(flagGap({ k: 5500, n: 10000 }, { k: 5000, n: 10000 })).toEqual({ a: null, b: null })
  })
})

describe('flagMulligan', () => {
  it('needs work at 25% or more over 30 games; never standout', () => {
    expect(flagMulligan(8, 30)).toBe('weak') // 26.7%
    expect(flagMulligan(7, 28)).toBeNull() // 25% but under 30 games
    expect(flagMulligan(10, 40)).toBe('weak') // exactly 25%
    expect(flagMulligan(9, 40)).toBeNull()
    expect(flagMulligan(0, 100)).toBeNull()
  })
})

describe('whyLine', () => {
  it('says the flag in a sentence', () => {
    expect(whyLine('standout', 30, 45, 'matches')).toBe('Standout: 67% over 45 matches, above even, even allowing for luck')
    expect(whyLine('weak', 18, 45, 'matches')).toBe('Needs work: 40% over 45 matches, below even, even allowing for luck')
    expect(whyLine(null, 1, 2, 'games')).toBe('')
  })
})
