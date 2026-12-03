/**
 * "Your overlay": how much the overlay was used and how its drafts went (port
 * of the live app's overlay_usage.dart). One summary per draft finished with
 * the overlay; nothing is recorded per pick. In the Lab the summaries stay in
 * this browser (services/overlayUsageStore.ts): there is no account to save to.
 */
import type { DraftState } from '../log/draftLog'
import { isTrophy } from '../limited/runs'
import type { LimitedRun } from '../models'
import type { PickTier } from './pickScore'

export interface OverlayDraftSummary {
  v: 1
  /** One per draft: the draft's key (event and first pick), or the event when there were no picks (Sealed). */
  id: string
  event: string
  set?: string
  /** Times the pop-up was opened since the summary before this one. */
  opens: number
  /** Packs the overlay showed, picks made while it showed one, and how many of those were its top or a strong pick. */
  packs: number
  picks: number
  top: number
  strong: number
  completedAt: string
  /** The suggested deck's cards and colours, to compare with the deck played later. */
  deck?: string[]
  deckColors?: string
}

/**
 * Counts one draft with the overlay watching: fed every change of the live
 * draft with the ranking on screen at that moment.
 */
export class OverlayTally {
  private seenPacks = new Set<string>()
  private shown: { grpId: number; tier: PickTier }[] = []
  private pickedSeen = -1
  picks = 0
  top = 0
  strong = 0
  event = ''
  set?: string

  get packs() {
    return this.seenPacks.size
  }

  observe(s: Pick<DraftState, 'event' | 'setCode' | 'picked' | 'pack' | 'packNumber' | 'pickNumber'>, ranked: readonly { grpId: number; tier: PickTier }[]) {
    if (this.event !== s.event) {
      // Another draft: start over.
      this.event = s.event
      this.set = s.setCode
      this.seenPacks.clear()
      this.shown = []
      this.pickedSeen = s.picked.length
      this.picks = this.top = this.strong = 0
    }
    if (this.pickedSeen < 0) this.pickedSeen = s.picked.length
    if (s.picked.length > this.pickedSeen && this.shown.length) {
      const took = s.picked[s.picked.length - 1]
      const tier = this.shown.find((c) => c.grpId === took)?.tier
      this.picks++
      if (tier === 'top') this.top++
      if (tier === 'strong') this.strong++
      this.shown = []
    }
    this.pickedSeen = s.picked.length
    if (s.pack.length) {
      this.seenPacks.add(`${s.packNumber}-${s.pickNumber}`)
      this.shown = [...ranked]
    }
  }

  summary(o: { id: string; opens: number; at: Date; deck?: string[]; deckColors?: string }): OverlayDraftSummary {
    return { v: 1, id: o.id, event: this.event, ...(this.set ? { set: this.set } : {}), opens: o.opens, packs: this.packs, picks: this.picks, top: this.top, strong: this.strong, completedAt: o.at.toISOString(), ...(o.deck?.length ? { deck: o.deck, deckColors: o.deckColors ?? '' } : {}) }
  }
}

export interface RunResults {
  runs: number
  wins: number
  losses: number
  trophies: number
  /** Matches won of those decided; null with none. */
  winRate: number | null
  avgWins: number | null
}

type Run = Pick<LimitedRun, 'id' | 'setName' | 'kind' | 'startedAt' | 'wins' | 'losses' | 'bo'>

export function runResults(runs: readonly Run[]): RunResults {
  const wins = runs.reduce((n, r) => n + r.wins, 0)
  const losses = runs.reduce((n, r) => n + r.losses, 0)
  return { runs: runs.length, wins, losses, trophies: runs.filter(isTrophy).length, winRate: wins + losses ? wins / (wins + losses) : null, avgWins: runs.length ? wins / runs.length : null }
}

/**
 * The runs played with an overlay-assisted deck: for each draft, the first
 * draft run of its set that started after the draft finished. (The Lab's runs
 * carry the set and the kind of event, not Arena's event id.)
 */
export function assistedRuns(drafts: readonly OverlayDraftSummary[], runs: readonly Run[]): Set<string> {
  const out = new Set<string>()
  const byStart = [...runs].sort((a, b) => a.startedAt.localeCompare(b.startedAt))
  for (const d of [...drafts].sort((a, b) => a.completedAt.localeCompare(b.completedAt))) {
    if (!d.set || /sealed/i.test(d.event)) continue
    const next = byStart.find((r) => r.setName === d.set && !out.has(r.id) && Date.parse(r.startedAt) >= Date.parse(d.completedAt))
    if (next) out.add(next.id)
  }
  return out
}

export interface OverlayUsage {
  drafts: OverlayDraftSummary[]
  /** Times opened: the saved summaries' plus the opens not saved with one yet. */
  opens: number
  packs: number
  picks: number
  top: number
  strong: number
  /** Share of picks that were the top pick, and that were a top or strong pick; null without picks. */
  topRate: number | null
  strongRate: number | null
  lastUsed: string | null
  /** Drafts by set, most first. */
  bySet: [string, number][]
  assisted: RunResults
  unassisted: RunResults
}

/** `drafts` from `from` on (all when not given), with the draft runs split into overlay-assisted ones and the rest. */
export function overlayUsage(drafts: readonly OverlayDraftSummary[], runs: readonly Run[], opts: { pendingOpens?: number; from?: Date } = {}): OverlayUsage {
  const from = opts.from?.getTime()
  const since = (iso: string) => from == null || Date.parse(iso) >= from
  const inRange = drafts.filter((d) => since(d.completedAt))
  const draftRuns = runs.filter((r) => !/sealed/i.test(r.kind) && since(r.startedAt))
  const assisted = assistedRuns(drafts, draftRuns)
  const sum = (k: 'opens' | 'packs' | 'picks' | 'top' | 'strong') => inRange.reduce((n, d) => n + d[k], 0)
  const picks = sum('picks')
  const bySet = new Map<string, number>()
  for (const d of inRange) bySet.set(d.set ?? 'Other', (bySet.get(d.set ?? 'Other') ?? 0) + 1)
  return {
    drafts: inRange,
    opens: sum('opens') + (opts.pendingOpens ?? 0),
    packs: sum('packs'),
    picks,
    top: sum('top'),
    strong: sum('strong'),
    topRate: picks ? sum('top') / picks : null,
    strongRate: picks ? (sum('top') + sum('strong')) / picks : null,
    lastUsed: inRange.length ? inRange.map((d) => d.completedAt).sort().at(-1)! : null,
    bySet: [...bySet].sort((a, b) => b[1] - a[1]),
    assisted: runResults(draftRuns.filter((r) => assisted.has(r.id))),
    unassisted: runResults(draftRuns.filter((r) => !assisted.has(r.id))),
  }
}
