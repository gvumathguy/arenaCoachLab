// Writes public/data/facts.json and public/data/sets.json from Scryfall.
//
// facts.json: for every card on Arena, what its rules text and stats say about
// it in Limited (rarity, removal/evasion/… tags from every face, power and
// toughness), as short rows (src/core/draft/cardFacts.ts). The overlay uses
// them to estimate a card in a set with no win-rate data yet, to count removal,
// and to describe a deck. No rules text is kept: only the tags worked out from it.
// sets.json: the sets Arena drafts, with their names and release dates.
//
// Three requests: Scryfall's bulk-data entry for Default Cards, that file (every
// printing; the cards whose games include Arena are kept), and the set list.
// Scryfall asks for bulk files rather than paging through searches.
//
// Run: npm run facts (re-run after a new set).
import { writeFileSync } from 'node:fs'
import { createInterface } from 'node:readline'
import { Readable } from 'node:stream'
import { createGunzip } from 'node:zlib'
import { RARITIES, scryfallRow, type FactRow, type ScryfallCard } from '../src/core/draft/cardFacts.ts'

const HEADERS = { 'User-Agent': 'ArenaCoachLab/1.0', Accept: 'application/json' }
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms))

/** Fetches a response; retries only when Scryfall is busy or failing (429, 5xx), waiting as its Retry-After says. */
async function fetchOk(url: string): Promise<Response> {
  for (let attempt = 0; ; attempt++) {
    const res = await fetch(url, { headers: HEADERS })
    if (res.ok) return res
    const retry = res.status === 429 || res.status >= 500
    if (!retry || attempt >= 3) throw new Error(`${url}: HTTP ${res.status}`)
    const after = Number(res.headers.get('Retry-After'))
    await wait(Number.isFinite(after) && after > 0 ? after * 1000 : 2000 * (attempt + 1))
  }
}
const get = async <T,>(url: string): Promise<T> => (await (await fetchOk(url)).json()) as T

const builtAt = new Date().toISOString().slice(0, 10)

type ArenaCard = ScryfallCard & { games?: string[]; released_at?: string; layout?: string }
/** Not cards a player drafts (a search leaves them out too). */
const NOT_CARDS = new Set(['token', 'double_faced_token', 'emblem', 'art_series', 'vanguard', 'scheme', 'planar'])
/**
 * Every Arena card from the Default Cards file (every English printing). Not
 * Oracle Cards: that file keeps one printing per card, and for about a fifth of
 * Arena's cards that printing is paper-only, so `games` doesn't say Arena.
 * Read as a stream of gzipped JSON lines (the file is large); the Arena
 * printing of lowest rarity (then the newest) gives each card's rarity.
 */
async function arenaCards(): Promise<Map<string, ArenaCard>> {
  const bulk = await get<{ download_uri?: string; jsonl_download_uri?: string }>('https://api.scryfall.com/bulk-data/default-cards')
  const url = bulk.jsonl_download_uri ?? bulk.download_uri
  if (!url) throw new Error('Scryfall bulk-data gave no Default Cards file')
  const res = await fetchOk(url)
  if (!res.body) throw new Error(`${url}: empty`)
  let stream: NodeJS.ReadableStream = Readable.fromWeb(res.body as import('node:stream/web').ReadableStream)
  if (url.endsWith('.gz')) stream = stream.pipe(createGunzip())
  const out = new Map<string, ArenaCard>()
  // A special printing (a bonus sheet, a guest mythic) mustn't make a set's common look rare: the lowest rarity wins.
  const rank = (c: ArenaCard) => {
    const i = RARITIES.indexOf(c.rarity as (typeof RARITIES)[number])
    return i < 0 ? RARITIES.length : i
  }
  const keep = (c: ArenaCard) => {
    if (!c?.name || !c.games?.includes('arena') || NOT_CARDS.has(c.layout ?? '')) return
    const had = out.get(c.name)
    if (!had || rank(c) < rank(had) || (rank(c) === rank(had) && (c.released_at ?? '') > (had.released_at ?? ''))) out.set(c.name, c)
  }
  if (!url.includes('jsonl')) {
    // The older JSON-array file.
    let text = ''
    for await (const chunk of stream) text += chunk.toString()
    for (const c of JSON.parse(text) as ArenaCard[]) keep(c)
    return out
  }
  for await (const line of createInterface({ input: stream, crlfDelay: Infinity })) if (line.trim()) keep(JSON.parse(line) as ArenaCard)
  return out
}

const cards: Record<string, FactRow> = {}
for (const [name, c] of await arenaCards()) cards[name] = scryfallRow(c)
const names = Object.keys(cards).sort((a, b) => a.localeCompare(b))
const rows = names.map((n) => `${JSON.stringify(n)}:${JSON.stringify(cards[n])}`).join(',\n')
writeFileSync(new URL('../public/data/facts.json', import.meta.url), `{"source":"Scryfall (default_cards, games: arena)","builtAt":"${builtAt}","cards":{\n${rows}\n}}\n`)
console.log(`Wrote facts for ${names.length} cards to public/data/facts.json`)

type ScrySet = { code?: string; arena_code?: string; name?: string; released_at?: string; set_type?: string; digital?: boolean }
const DRAFTABLE = new Set(['expansion', 'masters', 'draft_innovation', 'core', 'alchemy'])
const setList = (await get<{ data: ScrySet[] }>('https://api.scryfall.com/sets')).data
const sets = setList
  .filter((s) => s.code && s.name && DRAFTABLE.has(s.set_type ?? '') && (s.arena_code || s.digital || s.set_type === 'alchemy'))
  .map((s) => ({ code: (s.arena_code ?? s.code!).toUpperCase(), name: s.name!, released: s.released_at ?? null, type: s.set_type! }))
  .sort((a, b) => (b.released ?? '').localeCompare(a.released ?? ''))
const seen = new Set<string>()
const unique = sets.filter((s) => !seen.has(s.code) && seen.add(s.code))
writeFileSync(new URL('../public/data/sets.json', import.meta.url), `{"source":"Scryfall (/sets)","builtAt":"${builtAt}","sets":[\n${unique.map((s) => JSON.stringify(s)).join(',\n')}\n]}\n`)
console.log(`Wrote ${unique.length} sets to public/data/sets.json`)
