import { describe, expect, it } from 'vitest'
import { bestRank, currentRank, mergeRanks, migrateRanks, previousRank, rankDetail, rankName, rankScore, seasonHistory } from './ranks'
import { ranksFrom } from './log/toLab'
import type { RankInfo } from './models'

const r = (ladder: RankInfo['ladder'], season: number, tier: RankInfo['tier'], level: RankInfo['level'], at: string, extra: Partial<RankInfo> = {}): RankInfo => ({ ladder, season, tier, level, at, ...extra })

describe('two ladders, by season', () => {
  const h = [
    r('Constructed', 111, 'Diamond', 1, '2026-10-31'),
    r('Constructed', 112, 'Platinum', 2, '2026-11-05'),
    r('Constructed', 112, 'Diamond', 3, '2026-11-29'),
    r('Limited', 110, 'Gold', 1, '2026-09-30'),
    r('Limited', 112, 'Gold', 2, '2026-11-20'),
  ]
  it('this season is the newest season; last season is the final rank of the season before', () => {
    expect(rankName(currentRank(h, 'Constructed')!)).toBe('Diamond 3')
    expect(rankName(previousRank(h, 'Constructed')!)).toBe('Diamond 1')
    expect(previousRank(h, 'Limited')?.season).toBe(110) // the newest season before, even with a gap
    expect(previousRank([r('Limited', 112, 'Gold', 2, 'x')], 'Limited')).toBeUndefined()
  })
  it('merging keeps one rank per ladder and season, the latest', () => {
    const m = mergeRanks(h, [r('Constructed', 112, 'Mythic', 1, '2026-11-30', { mythicPercent: 90 })])
    expect(m.filter((x) => x.ladder === 'Constructed' && x.season === 112)).toHaveLength(1)
    expect(currentRank(m, 'Constructed')?.tier).toBe('Mythic')
    expect(previousRank(m, 'Constructed')?.tier).toBe('Diamond')
  })
  it('season history, scores and best rank', () => {
    expect(seasonHistory(h, 'Constructed').map((x) => x.season)).toEqual([111, 112])
    expect(rankScore(r('Constructed', 1, 'Bronze', 4, ''))).toBe(0)
    expect(rankScore(r('Constructed', 1, 'Diamond', 1, ''))).toBe(19)
    expect(rankScore(r('Constructed', 1, 'Mythic', 1, '', { mythicPercent: 50 }))).toBe(22)
    expect(rankName(bestRank(h, 'Constructed')!)).toBe('Diamond 1')
  })
  it('describes a rank', () => {
    expect(rankDetail(r('Constructed', 1, 'Mythic', 1, '', { mythicPercent: 87 }))).toBe('Top 13% of Mythic')
    expect(rankDetail(r('Constructed', 1, 'Mythic', 1, '', { mythicPlace: 245 }))).toBe('#245 on the Mythic leaderboard')
    expect(rankDetail(r('Limited', 1, 'Gold', 2, '', { step: 3 }))).toBe('3 of 6 pips to the next tier')
    expect(rankName(r('Limited', 1, 'Gold', 2, ''))).toBe('Gold 2')
  })
})

it('reads both ladders from the log with their own season numbers', () => {
  const ranks = ranksFrom({
    constructed: { season: 112, tier: 'Mythic', level: 1, percentile: 91.2, place: 0, won: 10, lost: 4 },
    limited: { season: 41, tier: 'Gold', level: 2, step: 3, won: 5, lost: 5 },
    at: '2026-11-30T00:00:00Z',
  })
  expect(ranks).toEqual([
    expect.objectContaining({ ladder: 'Constructed', season: 112, tier: 'Mythic', mythicPercent: 91.2 }),
    expect.objectContaining({ ladder: 'Limited', season: 41, tier: 'Gold', level: 2, step: 3 }),
  ])
})

it('migrates per-format ranks from older builds, keeping the best constructed one', () => {
  const m = migrateRanks([{ format: 'Standard', tier: 'Gold', step: 1 }, { format: 'Historic', tier: 'Diamond', step: 2 }, { format: 'Limited', tier: 'Silver', step: 4 }, null, { nonsense: true }])
  expect(m.map((x) => `${x.ladder} ${rankName(x)}`).sort()).toEqual(['Constructed Diamond 2', 'Limited Silver 4'])
})
