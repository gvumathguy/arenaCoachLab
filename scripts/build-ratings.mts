// Builds public/data/ratings/{SET}.json from 17Lands' public datasets (CC BY 4.0;
// the app credits 17Lands wherever these numbers show). Streams each file once,
// keeps nothing but the small per-card table. Run: npm run ratings [-- --sets TRK,FRA]
//
// Uses only the published datasets, never 17Lands' API (their usage guidelines
// discourage automated scraping of it). Needs network access to www.17lands.com
// and data.17landscapes.com.
import { mkdirSync, writeFileSync } from 'node:fs'
import { createInterface } from 'node:readline'
import { Readable } from 'node:stream'
import { createGunzip } from 'node:zlib'
import { DraftAggregator, GameAggregator, mergeRatings, type SetRatings } from '../src/core/draft/ratingsAggregate.ts'

const LIST = 'https://www.17lands.com/api/public_datasets'
const PAGE = 'https://www.17lands.com/public_datasets'
const OUT = new URL('../public/data/ratings/', import.meta.url)

type Dataset = { expansion: string; event_type: string; last_updated?: string; urls: { draft?: string; game?: string } }

const arg = (name: string) => {
  const i = process.argv.indexOf(`--${name}`)
  return i > 0 ? process.argv[i + 1] : undefined
}
const event = arg('event') ?? 'PremierDraft'
const howMany = Number(arg('count') ?? 3)

async function lines(url: string, onLine: (l: string) => void) {
  const res = await fetch(url)
  if (!res.ok || !res.body) throw new Error(`${url}: HTTP ${res.status}`)
  const rl = createInterface({ input: Readable.fromWeb(res.body as never).pipe(createGunzip()), crlfDelay: Infinity })
  let n = 0
  for await (const l of rl) {
    onLine(l)
    if (++n % 200_000 === 0) process.stdout.write(`  ${n.toLocaleString()} rows\r`)
  }
  process.stdout.write(`  ${n.toLocaleString()} rows\n`)
}

const all = (await (await fetch(LIST)).json()) as Dataset[]
// Newest first, as 17Lands lists them; Alchemy re-releases (Y25…, Y26…) left out.
const wanted = arg('sets')?.split(',').map((s) => s.trim().toUpperCase())
const pick = all.filter((d) => d.event_type === event && !/^Y\d\d/.test(d.expansion) && (!wanted || wanted.includes(d.expansion)))
const sets = wanted ? pick : pick.slice(0, howMany)
if (!sets.length) throw new Error(`no ${event} datasets for ${wanted?.join(',') ?? 'the newest sets'}`)

mkdirSync(OUT, { recursive: true })
const index: { set: string; event: string; datasetUpdated?: string; games: number; cards: number; hasWinRates: boolean }[] = []
for (const d of sets) {
  console.log(`${d.expansion} ${event} (dataset ${d.last_updated ?? '?'})`)
  const game = new GameAggregator()
  const draft = new DraftAggregator()
  if (d.urls.game) {
    console.log(' game data…')
    await lines(d.urls.game, (l) => game.add(l))
  } else console.log(' no game data yet: pick order only')
  if (d.urls.draft) {
    console.log(' draft data…')
    await lines(d.urls.draft, (l) => draft.add(l))
  }
  const g = game.result()
  const out: SetRatings = {
    set: d.expansion,
    event,
    source: '17Lands',
    sourceUrl: PAGE,
    license: 'CC BY 4.0',
    datasetUpdated: d.last_updated,
    builtAt: new Date().toISOString().slice(0, 10),
    games: g.games,
    baseline: g.baseline,
    cards: mergeRatings(g.cards, draft.result()),
  }
  writeFileSync(new URL(`${d.expansion}.json`, OUT), JSON.stringify(out))
  const n = Object.keys(out.cards).length
  index.push({ set: d.expansion, event, datasetUpdated: d.last_updated, games: g.games, cards: n, hasWinRates: g.games > 0 })
  console.log(` ${n} cards, ${g.games.toLocaleString()} games${g.baseline ? `, baseline ${(g.baseline * 100).toFixed(1)}%` : ''}`)
}
writeFileSync(new URL('index.json', OUT), JSON.stringify({ source: '17Lands', sourceUrl: PAGE, license: 'CC BY 4.0', sets: index }, null, 1))
console.log(`Wrote ${index.length} sets to public/data/ratings/`)
