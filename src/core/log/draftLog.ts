/**
 * Where a draft stands right now, from Arena's log (port of draft_log.dart):
 * the event and set, the pack on screen, which pick, and the cards picked so
 * far. Quick (bot) drafts, Premier/Traditional (player) drafts, and Sealed
 * pools (no picks, straight to deck building). Pure; never throws.
 */
import { classifyEvent } from './eventFormat'
import { JsonBlockScanner } from './jsonBlockScanner'
import { DEFAULT_LANDS, curveFit } from '../draft/landPlan'

export interface DraftState {
  sealed: boolean
  /** `PremierDraft_DSK_20240924`, or '' when the log didn't say. */
  event: string
  setCode?: string
  /** Card ids in the pack being picked from now (empty between packs). */
  pack: number[]
  /** 1-based pack (1–3) and pick (1–15). */
  packNumber: number
  pickNumber: number
  /** Cards picked so far, oldest first. */
  picked: number[]
  /** The last pick is made (Arena moved on to deck building). */
  complete: boolean
  /** The pack at pack 1 pick 1, when the log showed it (tells two drafts of one event apart). */
  firstPack?: number[]
}

type J = Record<string, unknown>
const isMap = (v: unknown): v is J => typeof v === 'object' && v !== null && !Array.isArray(v)
const SEALED = /sealed/i
const BUILD_MODULES = new Set(['GrantCardPool', 'DeckSelect', 'BuildDeck', 'DeckBuild'])

function decode(text: string): J | null {
  try {
    const v = JSON.parse(text)
    return isMap(v) ? v : null
  } catch {
    return null
  }
}
function ids(v: unknown): number[] {
  const list = typeof v === 'string' ? v.split(',') : Array.isArray(v) ? v : []
  return list.map((x) => Number.parseInt(String(x).trim(), 10)).filter((n) => Number.isFinite(n))
}
function int(v: unknown): number | undefined {
  if (typeof v === 'number') return Math.trunc(v)
  const n = Number.parseInt(String(v ?? ''), 10)
  return Number.isFinite(n) ? n : undefined
}
const str = (v: unknown) => (typeof v === 'string' ? v : undefined)

export class DraftLogReader {
  private scanner = new JsonBlockScanner()
  private s: DraftState | null = null
  private event = ''
  private joinedSealed?: string
  private counted = new Set<string>()

  get state(): DraftState | null {
    return this.s
  }

  /**
   * The draft began before the lines read: a pack or pick past the first, with
   * fewer picks than came before it (a Quick Draft logs each pick on its own, so
   * picks before the part read are missing; packs of at least 13 assumed).
   */
  get missingStart(): boolean {
    const s = this.s
    if (!s || s.sealed || s.complete) return false
    const before = (s.packNumber - 1) * 13 + (s.pickNumber - 1)
    return s.picked.length < before
  }

  /** Reads lines; returns whether the draft state changed. */
  feed(lines: Iterable<string>): boolean {
    let changed = false
    for (const line of lines) {
      try {
        // A new game ends the draft view.
        if (line.includes('MatchGameRoomStateChangedEvent') && this.s) {
          this.s = null
          changed = true
        }
        for (const block of this.scanner.feed(line)) {
          const j = decode(block)
          if (j && this.apply(j)) changed = true
        }
      } catch {
        /* skip the line */
      }
    }
    return changed
  }

  private fresh(event: string): DraftState {
    return { sealed: false, event, setCode: event ? classifyEvent(event).setCode : undefined, pack: [], packNumber: 1, pickNumber: 1, picked: [], complete: false }
  }
  private begin(event?: string) {
    if (!event || event === this.event) return
    this.event = event
    this.s = this.fresh(event)
  }
  private get cur(): DraftState {
    return this.s && !this.s.complete ? this.s : this.fresh(this.event)
  }
  private static done(j: J) {
    return j.DraftStatus === 'Completed' || j.IsPickingCompleted === true || (j.CurrentModule === 'DeckSelect' && typeof j.InternalEventName === 'string')
  }
  private finish(): boolean {
    if (!this.s || this.s.complete) return false
    this.s = { ...this.s, complete: true, pack: [] }
    return true
  }

  private apply(j: J): boolean {
    if (isMap(j.Course) && this.applySealed(j.Course)) return true
    if (Array.isArray(j.Courses)) {
      let any = false
      for (const c of j.Courses) if (isMap(c) && this.applySealed(c)) any = true
      if (any) return true
    }
    if (this.applySealed(j)) return true
    if (Array.isArray(j.CardPool) && this.applyPool(j)) return true
    if (DraftLogReader.done(j) && this.s) {
      const ev = j.InternalEventName
      if (typeof ev !== 'string' || ev === this.event) {
        this.applyPick(j)
        if (Array.isArray(j.PickedCards) && this.s) this.s = { ...this.s, picked: ids(j.PickedCards) }
        return this.finish()
      }
    }
    for (const k of ['Payload', 'payload', 'request', 'Request']) {
      const v = j[k]
      if (typeof v === 'string') {
        const inner = decode(v)
        if (inner && this.apply(inner)) return true
      } else if (isMap(v) && this.apply(v)) return true
    }
    if (Array.isArray(j.DraftPack)) {
      this.begin(str(j.EventName) ?? str(j.EventId))
      const pack = (int(j.PackNumber) ?? 0) + 1
      const pick = (int(j.PickNumber) ?? 0) + 1
      const c = this.cur
      const cards = ids(j.DraftPack)
      this.s = { ...c, pack: cards, packNumber: pack, pickNumber: pick, picked: Array.isArray(j.PickedCards) ? ids(j.PickedCards) : pack === 1 && pick === 1 ? [] : c.picked, complete: false, ...(pack === 1 && pick === 1 && cards.length ? { firstPack: cards } : {}) }
      return true
    }
    if (j.PackCards != null && ('SelfPick' in j || 'SelfPack' in j)) {
      const c = this.cur
      const pack = int(j.SelfPack) ?? c.packNumber
      const pick = int(j.SelfPick) ?? c.pickNumber
      const cards = ids(j.PackCards)
      this.s = { ...c, pack: cards, packNumber: pack, pickNumber: pick, picked: pack === 1 && pick === 1 ? [] : c.picked, complete: false, ...(pack === 1 && pick === 1 && cards.length ? { firstPack: cards } : {}) }
      return true
    }
    if (this.applyPick(j)) return true
    const ev = j.EventName ?? j.InternalEventName ?? j.EventId
    if (typeof ev === 'string' && SEALED.test(ev) && j.CardPool == null && j.CourseDeck == null) {
      this.joinedSealed = ev
      return false
    }
    if (typeof ev === 'string' && /draft/i.test(ev) && !('CourseDeck' in j) && ev !== this.event) {
      this.begin(ev)
      return true
    }
    return false
  }

  private applyPick(j: J): boolean {
    const info = isMap(j.PickInfo) ? j.PickInfo : null
    let picks: number[]
    if (info) {
      picks = ids(info.CardIds)
      if (!picks.length && int(info.CardId) != null) picks = [int(info.CardId)!]
    } else {
      picks = int(j.PickGrpId) != null ? [int(j.PickGrpId)!] : ids(j.GrpIds)
    }
    if (!picks.length) return false
    this.begin(str(info?.EventName) ?? str(j.EventId) ?? str(j.EventName))
    const c = this.cur
    const pack = int(info?.PackNumber ?? j.Pack ?? j.PackNumber)
    const pick = int(info?.PickNumber ?? j.Pick ?? j.PickNumber)
    if (pack != null && pick != null) {
      const key = `${c.event}|${pack}|${pick}`
      if (this.counted.has(key)) return true
      this.counted.add(key)
    } else if (picks.every((p) => c.picked.includes(p)) && c.picked.length >= (c.packNumber - 1) * 15 + c.pickNumber) {
      return true
    }
    this.s = { ...c, picked: [...c.picked, ...picks], pack: [] }
    return true
  }

  private applySealed(c: J): boolean {
    const ev = c.InternalEventName ?? c.EventName
    if (typeof ev !== 'string' || !SEALED.test(ev) || !Array.isArray(c.CardPool)) return false
    if (ev !== this.joinedSealed && !BUILD_MODULES.has(String(c.CurrentModule))) return false
    const pool = ids(c.CardPool)
    if (pool.length < 40) return false
    if (this.s?.sealed && this.s.event === ev && this.s.picked.length === pool.length) return false
    this.event = ev
    this.s = { sealed: true, event: ev, setCode: classifyEvent(ev).setCode, pack: [], packNumber: 0, pickNumber: 0, picked: pool, complete: true }
    return true
  }

  private applyPool(j: J): boolean {
    const pool = ids(j.CardPool)
    const ev = j.InternalEventName ?? j.EventName
    if (!pool.length || !this.s || (typeof ev === 'string' && ev !== this.event)) return false
    if (pool.length <= this.s.picked.length) return false
    this.s = { ...this.s, picked: pool }
    return true
  }
}

/**
 * A rough pick order with no win-rate data (the Lab has no 17lands feed):
 * cards in the colors you've picked most rank higher, then cards on the curve
 * for your land count (see landPlan.curveFit), creatures before other spells. Says so in the UI.
 */
export function rankPack<T extends { grpId: number; colors: string[]; manaValue?: number; type: string }>(pack: T[], picked: { colors: string[] }[], opts: { lands?: number; quality?: (c: T) => number } = {}): (T & { score: number; fits: boolean })[] {
  const lands = opts.lands ?? DEFAULT_LANDS
  const counts = new Map<string, number>()
  for (const p of picked) for (const c of p.colors) counts.set(c, (counts.get(c) ?? 0) + 1)
  const top = [...counts].sort((a, b) => b[1] - a[1]).slice(0, 2).map(([c]) => c)
  return pack
    .map((c) => {
      const fits = picked.length < 4 || c.colors.length === 0 || c.colors.every((x) => top.includes(x))
      // The curve follows the land count: cheaper with fewer lands, room for top end with more.
      const curve = curveFit(c.manaValue, lands)
      // Card quality (17Lands win rates when the set has them) counts most once colors are set.
      const quality = opts.quality?.(c) ?? 0
      const score = (fits ? 10 : 0) + curve + (c.type === 'creature' ? 2 : c.type === 'spell' ? 1 : 0) - (c.type === 'land' ? 4 : 0) + quality * 1.2
      return { ...c, score, fits }
    })
    .sort((a, b) => b.score - a.score)
}
