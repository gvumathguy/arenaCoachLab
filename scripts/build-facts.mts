// Writes public/data/facts.json and public/data/sets.json from Scryfall.
//
// facts.json: for every card on Arena, what its rules text and stats say about
// it in Limited (rarity, removal/evasion/… tags, power and toughness), as short
// rows (src/core/draft/cardFacts.ts). The overlay uses them to estimate a card
// in a set with no win-rate data yet, to count removal, and to describe a deck.
// No rules text is kept: only the tags worked out from it.
// sets.json: the sets Arena drafts, with their names and release dates.
//
// Run: npm run facts (re-run after a new set).
import { writeFileSync } from 'node:fs'
import { toRow, type FactRow } from '../src/core/draft/cardFacts.ts'

const HEADERS = { 'User-Agent': 'ArenaCoachLab/1.0', Accept: 'application/json' }
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms))

type Face = { oracle_text?: string; power?: string; toughness?: string }
type Card = Face & { name: string; rarity?: string; card_faces?: Face[] }
type Page = { data: Card[]; has_more: boolean; next_page?: string }

async function get<T>(url: string): Promise<T> {
  for (let attempt = 0; ; attempt++) {
    const res = await fetch(url, { headers: HEADERS })
    if (res.ok) return (await res.json()) as T
    if (attempt >= 3) throw new Error(`${url}: HTTP ${res.status}`)
    await wait(1500 * (attempt + 1))
  }
}

const builtAt = new Date().toISOString().slice(0, 10)

const cards: Record<string, FactRow> = {}
let url: string | undefined = 'https://api.scryfall.com/cards/search?q=game%3Aarena&unique=cards'
while (url) {
  const page: Page = await get<Page>(url)
  for (const c of page.data) {
    if (!c?.name) continue
    const front = c.card_faces?.[0]
    cards[c.name] = toRow({ rarity: c.rarity, oracle: c.oracle_text ?? front?.oracle_text ?? '', power: c.power ?? front?.power, toughness: c.toughness ?? front?.toughness })
  }
  url = page.has_more ? page.next_page : undefined
  await wait(120) // Scryfall asks for 50–100 ms between requests
}
const names = Object.keys(cards).sort((a, b) => a.localeCompare(b))
const rows = names.map((n) => `${JSON.stringify(n)}:${JSON.stringify(cards[n])}`).join(',\n')
writeFileSync(new URL('../public/data/facts.json', import.meta.url), `{"source":"Scryfall (game:arena)","builtAt":"${builtAt}","cards":{\n${rows}\n}}\n`)
console.log(`Wrote facts for ${names.length} cards to public/data/facts.json`)

type ScrySet = { code?: string; arena_code?: string; name?: string; released_at?: string; set_type?: string; digital?: boolean }
const DRAFTABLE = new Set(['expansion', 'masters', 'draft_innovation', 'core', 'alchemy'])
const all = (await get<{ data: ScrySet[] }>('https://api.scryfall.com/sets')).data
const sets = all
  .filter((s) => s.code && s.name && DRAFTABLE.has(s.set_type ?? '') && (s.arena_code || s.digital || s.set_type === 'alchemy'))
  .map((s) => ({ code: (s.arena_code ?? s.code!).toUpperCase(), name: s.name!, released: s.released_at ?? null, type: s.set_type! }))
  .sort((a, b) => (b.released ?? '').localeCompare(a.released ?? ''))
const seen = new Set<string>()
const unique = sets.filter((s) => !seen.has(s.code) && seen.add(s.code))
writeFileSync(new URL('../public/data/sets.json', import.meta.url), `{"source":"Scryfall (/sets)","builtAt":"${builtAt}","sets":[\n${unique.map((s) => JSON.stringify(s)).join(',\n')}\n]}\n`)
console.log(`Wrote ${unique.length} sets to public/data/sets.json`)
