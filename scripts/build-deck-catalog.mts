/**
 * Builds src/core/analysis/deckStrategyCatalog.ts from the live app's deck_strategy.dart
 * (its catalog of well-known synergy cards, combos and colour-pair names).
 *
 *   npm run deck-catalog -- /path/to/mtgArenaCoach
 *
 * Re-run when the live app's catalog changes; src/core/analysis/deckStrategyCatalog.test.ts
 * pins the counts, so update them with it.
 */
import { readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

const live = process.argv[2]
if (!live) {
  console.error('Usage: npm run deck-catalog -- /path/to/mtgArenaCoach')
  process.exit(1)
}
const dart = readFileSync(join(live, 'app/lib/core/analysis/deck_strategy.dart'), 'utf8')

/** Every Dart string literal in `block` ('…' or "…"), unescaped. */
function strings(block: string): string[] {
  const out: string[] = []
  for (const m of block.matchAll(/'((?:[^'\\]|\\.)*)'|"((?:[^"\\]|\\.)*)"/g)) out.push((m[1] ?? m[2]).replaceAll("\\'", "'"))
  return out
}

const themes = [...dart.matchAll(/const _(\w+) = _Theme\((.*?)\n\);/gs)].map((m) => {
  const body = m[2]
  const head = strings(body.split('enablers:')[0].split('payoffs:')[0])
  const enablers = /enablers: \{(.*?)\n {2}\}/s.exec(body)
  const payoffs = /payoffs: \{(.*?)\}[,\n]/s.exec(body)
  const support = /support: (.*?),?\n?$/s.exec(body)
  return { id: head[0], label: head[1], enablers: enablers ? strings(enablers[1]) : [], payoffs: payoffs ? strings(payoffs[1]) : [], support: strings(support![1])[0] }
})
const combos = /const _combos = <List<String>>\[(.*?)\n\];/s.exec(dart)![1].trim().split('\n').map(strings)
const guildList = strings(/const _guilds = \{(.*?)\n\};/s.exec(dart)![1])
const guilds = Object.fromEntries(guildList.flatMap((v, i) => (i % 2 === 0 ? [[v, guildList[i + 1]]] : [])))
if (themes.length === 0 || combos.length === 0 || guildList.length === 0) throw new Error('deck_strategy.dart has changed shape: nothing found')

const out = [
  "/** The live app's catalog of well-known synergy cards (deck_strategy.dart): the bundled card list has no rules text. Built by scripts/build-deck-catalog.mts (`npm run deck-catalog -- /path/to/mtgArenaCoach`); don't edit by hand. */",
  'export interface Theme { id: string; label: string; enablers: readonly string[]; payoffs: readonly string[]; /** What to add or do when one of its pieces underperforms. */ support: string }',
  '',
  `export const THEMES: readonly Theme[] = ${JSON.stringify(themes, null, 2)}`,
  '',
  '/** Combos that only work with every piece: all of them are key when all are in the deck. */',
  `export const COMBOS: readonly (readonly string[])[] = ${JSON.stringify(combos, null, 2)}`,
  '',
  `export const GUILDS: Record<string, string> = ${JSON.stringify(guilds, null, 2)}`,
  '',
].join('\n')
writeFileSync(join(import.meta.dirname, '../src/core/analysis/deckStrategyCatalog.ts'), out)
console.log(`${themes.length} themes (${themes.map((t) => `${t.id} ${t.enablers.length}+${t.payoffs.length}`).join(', ')}), ${combos.length} combos, ${Object.keys(guilds).length} colour names`)
