import { fromRow, isLand, toColors, type CardInfo, type CardRow } from '../cards/cardInfo'
import { Listeners } from './listeners'

/**
 * Card facts for Arena card ids and names. The live app's card list ships
 * with the Lab (public/data/cards.json, from 17lands), so a sync needs one
 * file load; ids the list doesn't know yet (new sets) go to Scryfall.
 */
export interface CardService {
  /** Loaded list: resolves once (never rejects). */
  ready(): Promise<void>
  byId(grpId: number): CardInfo | undefined
  /** Case-insensitive exact name (front face of a double-faced card works too). */
  byName(name: string): CardInfo | undefined
  /** Facts for every id, looking up unknown ones (missing ids are left out). */
  resolve(ids: number[]): Promise<Map<number, CardInfo>>
  /** The card has flash (public/data/flash.json): it follows instant timing. */
  hasFlash?(grpId: number): boolean
  /** Changes when the list loads. */
  version(): number
  subscribe(fn: () => void): () => void
}

/** A card list held in memory: the base for both the bundled service and test fakes. */
export class InMemoryCardService implements CardService {
  protected ids = new Map<number, CardInfo>()
  protected names = new Map<string, CardInfo>()
  protected listeners = new Listeners()
  protected v = 0
  protected flash = new Set<number>()

  constructor(cards: CardInfo[] = [], opts: { flash?: number[] } = {}) {
    this.add(cards)
    for (const id of opts.flash ?? []) this.flash.add(id)
  }

  hasFlash = (grpId: number) => this.flash.has(grpId)

  protected add(cards: Iterable<CardInfo>) {
    for (const c of cards) {
      this.ids.set(c.grpId, c)
      const key = c.name.toLowerCase()
      // Prefer the first printing seen; also index the front face of "A // B".
      // The first printing seen keeps the name, unless this is that same card with more facts.
      const keep = (k: string) => !this.names.has(k) || this.names.get(k)!.grpId === c.grpId
      if (keep(key)) this.names.set(key, c)
      const front = key.split(' // ')[0]
      if (keep(front)) this.names.set(front, c)
    }
    this.v++
    this.listeners.notify()
  }

  ready = () => Promise.resolve()
  byId = (grpId: number) => this.ids.get(grpId)
  byName = (name: string) => this.names.get(name.trim().toLowerCase())
  version = () => this.v
  subscribe = (fn: () => void) => this.listeners.subscribe(fn)

  async resolve(ids: number[]): Promise<Map<number, CardInfo>> {
    await this.ready()
    const out = new Map<number, CardInfo>()
    for (const id of ids) {
      const c = this.ids.get(id)
      if (c) out.set(id, c)
    }
    return out
  }
}

type Fetch = (url: string) => Promise<{ ok: boolean; status: number; json(): Promise<unknown> }>

/** The bundled list, loaded on first use, plus Scryfall for ids it doesn't know (rate limited, cached). */
export class BundledCardService extends InMemoryCardService {
  private loading: Promise<void> | null = null
  private missing = new Set<number>()
  /** Known cards already asked about a missing cost (asked once per visit). */
  private costChecked = new Set<number>()
  private lastRequest = 0
  private readonly base: string
  private readonly fetchFn: Fetch
  private readonly minGapMs: number
  private readonly now: () => number

  constructor(opts: { base?: string; fetch?: Fetch; minGapMs?: number; now?: () => number } = {}) {
    super()
    this.base = opts.base ?? './data/'
    this.fetchFn = opts.fetch ?? ((u) => fetch(u))
    this.now = opts.now ?? Date.now
    // Scryfall asks for at most 10 requests a second; stay under it.
    this.minGapMs = opts.minGapMs ?? 125
  }

  ready = (): Promise<void> => {
    this.loading ??= this.load()
    return this.loading
  }

  private async load() {
    try {
      const [cardsRes, costsRes, flashRes] = await Promise.all([this.fetchFn(`${this.base}cards.json`), this.fetchFn(`${this.base}mana_costs.json`), this.fetchFn(`${this.base}flash.json`).catch(() => null)])
      const rows = cardsRes.ok ? ((await cardsRes.json()) as Record<string, CardRow>) : {}
      const costs = costsRes.ok ? ((await costsRes.json()) as Record<string, string>) : {}
      if (flashRes?.ok) for (const id of ((await flashRes.json()) as { ids?: number[] }).ids ?? []) this.flash.add(id)
      this.add(Object.entries(rows).map(([id, r]) => fromRow(Number(id), r, costs[r[0]])))
      this.cacheRead()
      this.askedRead()
    } catch {
      /* no list: names stay unknown until Scryfall answers */
    }
  }

  async resolve(ids: number[]): Promise<Map<number, CardInfo>> {
    await this.ready()
    const out = new Map<number, CardInfo>()
    const unknown: number[] = []
    for (const id of new Set(ids)) {
      const c = this.ids.get(id)
      if (c) out.set(id, c)
      else if (!this.missing.has(id)) unknown.push(id)
    }
    // Cards the bundled cost list lacks (Alchemy's rebalanced A- cards): their real cost from Scryfall.
    for (const [id, c] of out) if (!c.manaCost && !isLand(c.typeLine) && !this.costChecked.has(id)) unknown.push(id)
    const found: CardInfo[] = []
    for (const id of unknown) {
      this.costChecked.add(id)
      const c = await this.scryfall(id)
      // Scryfall knows the card but has no cost for it either: don't ask again for a while.
      if (c && !c.manaCost && out.has(id)) this.asked.set(id, this.now())
      if (c) {
        const known = out.get(id)
        const merged = known ? { ...known, manaCost: c.manaCost ?? known.manaCost, manaValue: c.manaValue ?? known.manaValue } : c
        found.push(merged)
        out.set(id, merged)
      }
    }
    if (found.length) {
      this.add(found)
      this.cacheWrite(found)
    }
    if (unknown.length) this.askedWrite()
    return out
  }

  private async scryfall(id: number): Promise<CardInfo | undefined> {
    const wait = this.lastRequest + this.minGapMs - Date.now()
    if (wait > 0) await new Promise((r) => setTimeout(r, wait))
    this.lastRequest = Date.now()
    try {
      const res = await this.fetchFn(`https://api.scryfall.com/cards/arena/${id}`)
      if (res.status === 404) {
        this.missing.add(id)
        this.asked.set(id, this.now())
        return undefined
      }
      if (!res.ok) return undefined
      const j = (await res.json()) as Record<string, unknown>
      const faces = Array.isArray(j.card_faces) ? (j.card_faces as Record<string, unknown>[]) : []
      const front = faces[0] ?? {}
      const colors = (Array.isArray(j.colors) ? j.colors : Array.isArray(front.colors) ? front.colors : []) as string[]
      return {
        grpId: id,
        name: String(j.name ?? ''),
        typeLine: typeof j.type_line === 'string' ? j.type_line : undefined,
        manaValue: typeof j.cmc === 'number' ? Math.round(j.cmc) : undefined,
        manaCost: typeof j.mana_cost === 'string' ? j.mana_cost : typeof front.mana_cost === 'string' ? (front.mana_cost as string) : undefined,
        colors: toColors(colors.join('')),
      }
    } catch {
      return undefined // network error: try again on a later sync
    }
  }

  /**
   * Ids Scryfall had no card (404) or no cost for, and when it said so. Remembered
   * across visits, so a fresh visit's first Sync doesn't ask about every one of
   * them again at 8 a second (that took ~30 s on a real log): a missing card for a
   * day (Scryfall adds new sets' Arena ids around release), a missing cost for a week.
   */
  private asked = new Map<number, number>()
  private static ASKED_KEY = 'acl-card-asked'
  private static MISSING_DAYS = 1
  private static NO_COST_DAYS = 7
  private askedRead() {
    try {
      const raw = localStorage.getItem(BundledCardService.ASKED_KEY)
      if (!raw) return
      const day = 86_400_000
      for (const [key, at] of Object.entries(JSON.parse(raw) as Record<string, number>)) {
        const id = Number(key)
        if (typeof at !== 'number') continue
        // A known card was only asked about its cost; an id not in the list had no card.
        const known = this.ids.has(id)
        if (at < this.now() - (known ? BundledCardService.NO_COST_DAYS : BundledCardService.MISSING_DAYS) * day) continue
        this.asked.set(id, at)
        if (known) this.costChecked.add(id)
        else this.missing.add(id)
      }
    } catch {
      /* nothing remembered */
    }
  }
  private askedWrite() {
    try {
      const cutoff = this.now() - BundledCardService.NO_COST_DAYS * 86_400_000
      const keep = [...this.asked].filter(([, at]) => at >= cutoff).slice(-5000)
      localStorage.setItem(BundledCardService.ASKED_KEY, JSON.stringify(Object.fromEntries(keep)))
    } catch {
      /* not remembered */
    }
  }

  private static KEY = 'acl-card-cache'
  private cacheRead() {
    try {
      const raw = localStorage.getItem(BundledCardService.KEY)
      if (raw) this.add(JSON.parse(raw) as CardInfo[])
    } catch {
      /* no cache */
    }
  }
  private cacheWrite(found: CardInfo[]) {
    try {
      const raw = localStorage.getItem(BundledCardService.KEY)
      const all = [...(raw ? (JSON.parse(raw) as CardInfo[]) : []), ...found].slice(-2000)
      localStorage.setItem(BundledCardService.KEY, JSON.stringify(all))
    } catch {
      /* not remembered */
    }
  }
}
