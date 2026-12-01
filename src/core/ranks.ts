import type { RankInfo, RankLadder, RankTier } from './models'

/** Arena's rank tiers, lowest first. */
export const TIERS: RankTier[] = ['Bronze', 'Silver', 'Gold', 'Platinum', 'Diamond', 'Mythic']

const key = (r: RankInfo) => `${r.ladder}|${r.season ?? '?'}`
const newer = (a: RankInfo, b: RankInfo) => (a.at ?? '') >= (b.at ?? '')

/**
 * Keeps one rank per ladder and season: the latest seen. Arena's log only
 * reports the current season, so this history is how the last season's final
 * rank is known.
 */
export function mergeRanks(history: readonly RankInfo[], incoming: readonly RankInfo[]): RankInfo[] {
  const by = new Map<string, RankInfo>()
  for (const r of [...history, ...incoming]) {
    const old = by.get(key(r))
    if (!old || newer(r, old)) by.set(key(r), r)
  }
  return [...by.values()]
}

const forLadder = (h: readonly RankInfo[], ladder: RankLadder) => h.filter((r) => r.ladder === ladder)
const bySeasonThenTime = (a: RankInfo, b: RankInfo) => (b.season ?? -1) - (a.season ?? -1) || (b.at ?? '').localeCompare(a.at ?? '')

/** The ladder's rank this season: the newest season seen. */
export function currentRank(history: readonly RankInfo[], ladder: RankLadder): RankInfo | undefined {
  return [...forLadder(history, ladder)].sort(bySeasonThenTime)[0]
}

/** The ladder's final rank last season: the latest seen in the newest season before the current one. */
export function previousRank(history: readonly RankInfo[], ladder: RankLadder): RankInfo | undefined {
  const cur = currentRank(history, ladder)
  if (cur?.season == null) return undefined
  return [...forLadder(history, ladder)].filter((r) => r.season != null && r.season < cur.season!).sort(bySeasonThenTime)[0]
}

/** "Mythic", "Diamond 2". */
export const rankName = (r: RankInfo) => (r.tier === 'Mythic' ? 'Mythic' : `${r.tier} ${r.level}`)

/** "Top 13% of Mythic", "#245 Mythic", "3 of 6 pips". */
export function rankDetail(r: RankInfo): string {
  if (r.tier === 'Mythic') {
    if (r.mythicPlace) return `#${r.mythicPlace} on the Mythic leaderboard`
    if (r.mythicPercent != null) return `Top ${Math.max(1, Math.round(100 - r.mythicPercent))}% of Mythic`
    return 'Mythic'
  }
  const pips = r.tier === 'Bronze' ? 4 : 6
  return r.step != null ? `${r.step} of ${pips} pips to the next tier` : `Tier ${r.level} of 4`
}

/** Ranks saved by older builds (one per format): Limited stays Limited, every other format is Constructed. */
export function migrateRanks(old: readonly unknown[]): RankInfo[] {
  const out: RankInfo[] = []
  for (const r of old as Record<string, unknown>[]) {
    if (!r || typeof r !== 'object') continue
    if (r.ladder === 'Constructed' || r.ladder === 'Limited') {
      out.push(r as unknown as RankInfo)
      continue
    }
    const tier = TIERS.find((t) => t === r.tier)
    if (!tier) continue
    const level = Math.min(4, Math.max(1, Number(r.step ?? r.level ?? 4))) as 1 | 2 | 3 | 4
    out.push({ ladder: r.format === 'Limited' ? 'Limited' : 'Constructed', tier, level, mythicPercent: typeof r.mythicPercent === 'number' ? r.mythicPercent : undefined })
  }
  // Older builds had one entry per constructed format: keep the highest.
  const best = new Map<string, RankInfo>()
  for (const r of out) {
    const k = `${r.ladder}|${r.season ?? '?'}`
    const o = best.get(k)
    const score = (x: RankInfo) => TIERS.indexOf(x.tier) * 10 - x.level
    if (!o || score(r) > score(o)) best.set(k, r)
  }
  return [...best.values()]
}

/**
 * A rank as one number for charts: each tier spans 4 (tier 4 at its bottom,
 * tier 1 at its top); Mythic sits above Diamond 1 and rises with its percentile.
 * Bronze 4 is 0, Diamond 1 is 19, Mythic 20–24.
 */
export function rankScore(r: RankInfo): number {
  if (r.tier === 'Mythic') return 20 + (r.mythicPlace ? 4 : ((r.mythicPercent ?? 0) / 100) * 4)
  return TIERS.indexOf(r.tier) * 4 + (4 - r.level)
}

/** The final rank of each season on a ladder, oldest first (seasons without a number are left out). */
export function seasonHistory(history: readonly RankInfo[], ladder: RankLadder): RankInfo[] {
  const by = new Map<number, RankInfo>()
  for (const r of history) {
    if (r.ladder !== ladder || r.season == null) continue
    const o = by.get(r.season)
    if (!o || (r.at ?? '') >= (o.at ?? '')) by.set(r.season, r)
  }
  return [...by.values()].sort((a, b) => a.season! - b.season!)
}

/** Best rank ever on a ladder (highest score; the earlier season wins a tie). */
export function bestRank(history: readonly RankInfo[], ladder: RankLadder): RankInfo | undefined {
  return seasonHistory(history, ladder).reduce<RankInfo | undefined>((best, r) => (!best || rankScore(r) > rankScore(best) ? r : best), undefined)
}
