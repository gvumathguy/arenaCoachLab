// Writes public/data/flash.json: the Arena ids of every card with flash, from
// Scryfall's search (keyword:flash game:arena, every printing). The play-by-play
// flags treat these like instants: holding one with mana up is a plan, not a
// missed play. Run: npm run flash (re-run after a new set).
import { writeFileSync } from 'node:fs'

const OUT = new URL('../public/data/flash.json', import.meta.url)
const HEADERS = { 'User-Agent': 'ArenaCoachLab/1.0', Accept: 'application/json' }
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms))

type Page = { data: { name: string; arena_id?: number }[]; has_more: boolean; next_page?: string; total_cards: number }

let url: string | undefined = 'https://api.scryfall.com/cards/search?q=keyword%3Aflash+game%3Aarena&unique=prints'
const ids = new Set<number>()
let names = 0
while (url) {
  const res = await fetch(url, { headers: HEADERS })
  if (!res.ok) throw new Error(`${url}: HTTP ${res.status}`)
  const page = (await res.json()) as Page
  for (const c of page.data) {
    names++
    if (c.arena_id) ids.add(c.arena_id)
  }
  url = page.has_more ? page.next_page : undefined
  await wait(120) // Scryfall asks for 50–100 ms between requests
}
const sorted = [...ids].sort((a, b) => a - b)
writeFileSync(OUT, JSON.stringify({ source: 'Scryfall (keyword:flash game:arena)', builtAt: new Date().toISOString().slice(0, 10), ids: sorted }) + '\n')
console.log(`Wrote ${sorted.length} Arena ids with flash (${names} printings) to public/data/flash.json`)
