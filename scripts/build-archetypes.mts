// Writes public/data/archetypes.json: per Arena format, the deck archetype
// names MTGTop8 shows (e.g. "The Rock (Golgari Control)") and up to 16 signature
// nonland cards that identify each (cards in at least half of its recent lists). The
// matchups label an opponent's deck with these names when the cards they showed
// match. Only names and card names are kept, never whole decklists.
//
// Polite by design: robots.txt is read first (stops if our pages are
// disallowed) and its Crawl-delay honoured, requests are sequential, the
// User-Agent is generic, and raw pages are cached in .cache/mtgtop8/ (gitignored)
// so a re-run only fetches what it hasn't seen. `--fresh` ignores the cache;
// `--offline` builds from the cache alone.
//
// Run: npm run archetypes  (re-run after a new set or a meta shift)
import { existsSync, mkdirSync, readFileSync, statSync, writeFileSync } from 'node:fs'
import { createHash } from 'node:crypto'
import { colorsFromName, styleFromName, type DeckStyle } from '../src/core/deckType.ts'
import type { ManaColor } from '../src/core/models.ts'

const SITE = 'https://mtgtop8.com'
const OUT = new URL('../public/data/archetypes.json', import.meta.url)
const CACHE = new URL('../.cache/mtgtop8/', import.meta.url)
const CARDS = new URL('../public/data/cards.json', import.meta.url)
const HEADERS = { 'User-Agent': 'ArenaCoachLabArchetypeIndexer/1.0' }
const FRESH = process.argv.includes('--fresh')
/** `--offline`: cached pages only (no requests); pages not cached yet count as empty. */
const OFFLINE = process.argv.includes('--offline')
/** Lab format ← MTGTop8 format codes, first wins on a shared archetype name. Arena's Pioneer queue was Explorer; Timeless and Alchemy count as Historic in the Lab. */
const FORMATS: Record<string, string[]> = { Standard: ['ST'], Pioneer: ['PI', 'EXP'], Historic: ['HI', 'ALCH'] }
const MAX_ARCHETYPES = 30
const LISTS_PER_ARCHETYPE = 4
// 16 cards in half the lists, not 8 in most: an opponent shows a handful of cards a game, and against the
// lists fetched on 2026-12-02 three random cards then named the deck 88% of the time instead of 61%, with
// fewer wrong names (0.5% from 1.3%).
const SIGNATURE_CARDS = 16
/** A signature card is in at least this share of the archetype's lists. */
const MIN_PRESENCE = 0.5
const PATHS_USED = ['/format', '/archetype', '/mtgo']
/** Days a cached format or archetype page stays usable. */
const CACHE_DAYS = 7

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms))
let delayMs = 5000
let lastFetch = 0
let fetched = 0
let cached = 0

async function get(path: string): Promise<string> {
  mkdirSync(CACHE, { recursive: true })
  const file = new URL(`${path.replace(/[^A-Za-z0-9]+/g, '_').slice(0, 60)}-${createHash('sha1').update(path).digest('hex').slice(0, 8)}.txt`, CACHE)
  // Format and archetype pages follow a rolling window (and the index names the current windows), so their
  // cached copies expire after a week; a deck list never changes. --fresh refetches everything.
  const rolling = /^\/(format|archetype)\?/.test(path)
  const expired = rolling && !OFFLINE && existsSync(file) && Date.now() - statSync(file).mtimeMs > CACHE_DAYS * 86_400_000
  if (!FRESH && !expired && existsSync(file)) { cached++; return readFileSync(file, 'utf8') }
  if (OFFLINE) return ''
  const since = Date.now() - lastFetch
  if (since < delayMs) await wait(delayMs - since)
  lastFetch = Date.now()
  const res = await fetch(SITE + path, { headers: HEADERS })
  if (!res.ok) throw new Error(`${path}: HTTP ${res.status}`)
  const charset = /charset=([\w-]+)/i.exec(res.headers.get('content-type') ?? '')?.[1] ?? 'utf-8'
  const text = new TextDecoder(charset.toLowerCase() === 'iso-8859-1' ? 'latin1' : charset).decode(await res.arrayBuffer())
  writeFileSync(file, text)
  fetched++
  process.stdout.write('.')
  return text
}

/** Stops unless robots.txt lets any agent read the pages used here; takes its Crawl-delay. */
async function checkRobots() {
  const res = await fetch(`${SITE}/robots.txt`, { headers: HEADERS })
  if (!res.ok) { console.log(`robots.txt: HTTP ${res.status}, going on with a ${delayMs / 1000}s delay`); return }
  let applies = false
  const disallow: string[] = []
  for (const raw of (await res.text()).split('\n')) {
    const [k, ...rest] = raw.replace(/#.*/, '').split(':')
    const key = k.trim().toLowerCase()
    const value = rest.join(':').trim()
    if (key === 'user-agent') applies = value === '*'
    else if (applies && key === 'disallow' && value) disallow.push(value)
    else if (applies && key === 'crawl-delay' && Number(value) > 0) delayMs = Math.max(delayMs, Number(value) * 1000)
  }
  const blocked = PATHS_USED.filter((p) => disallow.some((d) => d === '/' || p.startsWith(d)))
  if (blocked.length) { console.error(`robots.txt disallows ${blocked.join(', ')}: stopping.`); process.exit(1) }
  console.log(`robots.txt allows ${PATHS_USED.join(', ')} (disallowed: ${disallow.join(', ') || 'nothing'}); ${delayMs / 1000}s between requests`)
}

const decode = (s: string) => s.replace(/&amp;/g, '&').replace(/&#39;|&apos;/g, "'").replace(/&quot;/g, '"').trim()

/** The format page's metagame windows: label → meta id ("Last 2 Months" → 193). */
function metaWindows(html: string, code: string): Map<string, string> {
  const re = new RegExp(`href="\\?f=${code}&meta=(\\d+)&a="><div[^>]*>([^<]+)<`, 'g')
  return new Map([...html.matchAll(re)].map((m) => [m[2].trim(), m[1]]))
}
const deckCount = (html: string) => Number(/(\d+) decks/.exec(html)?.[1] ?? 0)
/** Below this many decks in the last two months, the window is too thin to name a metagame. */
const MIN_DECKS = 40

/**
 * The metagame page to read: the last two months when it has enough decks
 * (more archetypes than the 2-week default), else the newest full year
 * (Historic has few recent events). Null when there is neither: a format with
 * only all-time lists (Explorer, Alchemy) would name decks nobody plays now.
 */
async function metagame(code: string): Promise<{ label: string; meta: string; html: string } | null> {
  const windows = metaWindows(await get(`/format?f=${code}`), code)
  const year = new Date().getUTCFullYear()
  for (const label of ['Last 2 Months', `All ${year} Decks`, `All ${year - 1} Decks`]) {
    const meta = windows.get(label)
    if (!meta) continue
    const html = await get(`/format?f=${code}&meta=${meta}`)
    if (deckCount(html) >= MIN_DECKS) return { label, meta, html }
  }
  return null
}

type Group = 'Aggro' | 'Control' | 'Combo'

/** Archetype links on a format page, with their meta share and the heading MTGTop8 lists them under (AGGRO, CONTROL, COMBO). */
function archetypes(html: string, code: string) {
  const heads = [...html.matchAll(/class=meta_arch[^>]*>\s*(AGGRO|CONTROL|COMBO)\b/g)].map((m) => ({ at: m.index, group: (m[1][0] + m[1].slice(1).toLowerCase()) as Group }))
  const out: { id: string; name: string; share: number; group: Group | null }[] = []
  const re = new RegExp(`href=archetype\\?a=(\\d+)&meta=(\\d+)&f=${code}>([^<]+)</a></div>[\\s\\S]{0,200}?class=S14>([\\d.]+) %`, 'g')
  for (const m of html.matchAll(re)) {
    if (out.some((a) => a.id === m[1])) continue
    const group = heads.filter((h) => h.at < m.index).at(-1)?.group ?? null
    out.push({ id: m[1], name: decode(m[3]), share: Number(m[4]), group })
  }
  return out
}

/** Deck ids on an archetype page, newest first as listed. */
const deckIds = (html: string) => [...new Set([...html.matchAll(/event\?e=\d+&d=(\d+)/g)].map((m) => m[1]))]

/** Main-deck card names of an MTGO export (sideboard dropped). */
function mainDeck(text: string): string[] {
  const out: string[] = []
  for (const line of text.split(/\r?\n/)) {
    if (/^sideboard/i.test(line.trim())) break
    const m = /^\s*\d+\s+(.+?)\s*$/.exec(line)
    if (m) out.push(m[1])
  }
  return out
}

// Card types, mana values and colors from the bundled list: lands are left out of signatures. MTGO writes split and room cards as "A/B".
type Info = { type: string; mv: number; colors: string }
const infoOf = new Map<string, Info>()
for (const [name, type, mv, colors] of Object.values(JSON.parse(readFileSync(CARDS, 'utf8')) as Record<string, [string, string, number, string]>)) {
  const info = { type, mv, colors }
  infoOf.set(name.toLowerCase(), info)
  const front = name.split(' // ')[0].toLowerCase()
  if (!infoOf.has(front)) infoOf.set(front, info)
}
const info = (name: string) => infoOf.get(name.toLowerCase()) ?? infoOf.get(name.split(' // ')[0].toLowerCase())

/** Colors of the cards most lists share (a color needs two such cards, so one hybrid or splash card doesn't add it). */
function colorsOfCards(common: string[], min = 2): ManaColor[] {
  const n = new Map<string, number>()
  for (const c of common) for (const col of new Set(info(c)?.colors ?? '')) n.set(col, (n.get(col) ?? 0) + 1)
  return (['W', 'U', 'B', 'R', 'G'] as ManaColor[]).filter((c) => (n.get(c) ?? 0) >= min)
}

/**
 * The play style: what the name says ("Midrange", "Ramp", "Tempo", "Control",
 * "Aggro", "The Rock"); else MTGTop8's heading, refined by the curve: a
 * "control" deck that is mostly creatures, or an "aggro" deck whose shared
 * spells average 3+ mana, is Midrange.
 */
function styleOf(name: string, group: Group | null, common: string[]): DeckStyle | null {
  const named = styleFromName(name)
  if (named) return named
  const known = common.map(info).filter((i): i is Info => !!i)
  const creatures = known.filter((i) => /Creature/.test(i.type.split(' // ')[0])).length
  const avgMv = known.length ? known.reduce((s, i) => s + Math.min(i.mv, 8), 0) / known.length : 0
  if (group === 'Control' && known.length && creatures / known.length >= 0.4) return 'Midrange'
  if (group === 'Aggro' && avgMv >= 3) return 'Midrange'
  return group
}
const BASIC = /^(snow-covered )?(plains|island|swamp|mountain|forest|wastes)$/i
function arenaName(mtgo: string): string {
  return mtgo.includes('/') && !mtgo.includes(' // ') ? mtgo.split('/').map((s) => s.trim()).join(' // ') : mtgo
}
function isLand(name: string): boolean {
  if (BASIC.test(name)) return true
  const t = info(name)?.type
  return t ? /\bLand\b/.test(t) && !/\b(Creature|Artifact|Enchantment|Instant|Sorcery)\b/.test(t.split(' // ')[0]) : false
}

async function main() {
  if (!OFFLINE) await checkRobots()
  type Entry = { name: string; colors: ManaColor[]; style: DeckStyle | null; group: Group | null; cards: string[]; from: string }
  const result: Record<string, Entry[]> = {}
  const counts: string[] = []
  for (const [labFormat, codes] of Object.entries(FORMATS)) {
    const list: Entry[] = []
    for (const code of codes) {
      const window = await metagame(code)
      if (!window) { counts.push(`${labFormat} ← ${code}: skipped (no recent metagame on MTGTop8)`); continue }
      const { meta, html: page } = window
      // "Other - Aggro" and the like are MTGTop8's catch-all buckets, not archetypes.
      const found = archetypes(page, code).filter((a) => !/^other\b/i.test(a.name)).sort((a, b) => b.share - a.share).slice(0, MAX_ARCHETYPES)
      let kept = 0
      for (const a of found) {
        if (list.some((x) => x.name === a.name)) continue
        const ids = deckIds(await get(`/archetype?a=${a.id}&meta=${meta}&f=${code}`)).slice(0, LISTS_PER_ARCHETYPE)
        const lists: string[][] = []
        for (const d of ids) lists.push([...new Set(mainDeck(await get(`/mtgo?d=${d}`)).map(arenaName).filter((n) => !isLand(n)))])
        if (lists.length < 2) continue // one list can't say which cards define the deck
        const presence = new Map<string, number>()
        for (const l of lists) for (const c of l) presence.set(c, (presence.get(c) ?? 0) + 1)
        const common = [...presence.entries()]
          .filter(([, n]) => n / lists.length >= MIN_PRESENCE)
          .sort((x, y) => y[1] - x[1] || x[0].localeCompare(y[0]))
          .map(([c]) => c)
        const cards = common.slice(0, SIGNATURE_CARDS)
        if (cards.length < 3) continue
        // "4/5C Control" plays every color it touches, so one card is enough there.
        const colors = colorsFromName(a.name) ?? colorsOfCards(common, /\b[45](\/5)?C\b/i.test(a.name) ? 1 : 2)
        list.push({ name: a.name, colors, style: styleOf(a.name, a.group, common), group: a.group, cards, from: code })
        kept++
      }
      counts.push(`${labFormat} ← ${code} (${window.label}, ${deckCount(page)} decks): ${found.length} archetypes listed, ${kept} kept`)
    }
    result[labFormat] = list
  }
  writeFileSync(OUT, JSON.stringify({ source: 'MTGTop8', url: `${SITE}/index`, builtAt: new Date().toISOString().slice(0, 10), formats: result }, null, 1) + '\n')
  console.log(`\n${counts.join('\n')}\nFetched ${fetched} pages (${cached} from cache). Wrote public/data/archetypes.json`)
}

await main()
