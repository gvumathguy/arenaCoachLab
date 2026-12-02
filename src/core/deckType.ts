// Generic deck types ("Green-Black Midrange"): the colors in words plus a play
// style. No runtime imports, so scripts/build-archetypes.mts can use it too.
import type { ManaColor } from './models'

export const STYLES = ['Aggro', 'Midrange', 'Control', 'Combo', 'Ramp', 'Tempo'] as const
export type DeckStyle = (typeof STYLES)[number]

const ORDER: ManaColor[] = ['W', 'U', 'B', 'R', 'G']
const WORD: Record<ManaColor, string> = { W: 'White', U: 'Blue', B: 'Black', R: 'Red', G: 'Green' }
const key = (colors: readonly ManaColor[]) => ORDER.filter((c) => colors.includes(c)).join('')

/** Guild names, written in the order players say the colors (Golgari is Green-Black). */
const GUILDS: Record<string, { name: string; said: ManaColor[] }> = {
  WU: { name: 'Azorius', said: ['W', 'U'] },
  UB: { name: 'Dimir', said: ['U', 'B'] },
  BR: { name: 'Rakdos', said: ['B', 'R'] },
  RG: { name: 'Gruul', said: ['R', 'G'] },
  WG: { name: 'Selesnya', said: ['G', 'W'] },
  WB: { name: 'Orzhov', said: ['W', 'B'] },
  UR: { name: 'Izzet', said: ['U', 'R'] },
  BG: { name: 'Golgari', said: ['G', 'B'] },
  WR: { name: 'Boros', said: ['R', 'W'] },
  UG: { name: 'Simic', said: ['G', 'U'] },
}
const SHARDS: Record<string, string> = {
  WUG: 'Bant', WUB: 'Esper', UBR: 'Grixis', BRG: 'Jund', WRG: 'Naya',
  WBG: 'Abzan', WUR: 'Jeskai', UBG: 'Sultai', WBR: 'Mardu', URG: 'Temur',
}

/** "Green-Black", "Mono-Red", "Jund", "Four-Color". */
export function colorWords(colors: readonly ManaColor[]): string {
  const k = key(colors)
  if (k.length === 0) return 'Colorless'
  if (k.length === 1) return `Mono-${WORD[k as ManaColor]}`
  if (k.length === 2) return GUILDS[k].said.map((c) => WORD[c]).join('-')
  if (k.length === 3) return SHARDS[k]
  return k.length === 4 ? 'Four-Color' : 'Five-Color'
}

/** The generic deck type: "Green-Black Midrange" (just the colors when the style is unknown). */
export function deckTypeName(colors: readonly ManaColor[], style?: DeckStyle | null): string {
  return style ? `${colorWords(colors)} ${style}` : colorWords(colors)
}

const LETTERS: Record<string, ManaColor> = { W: 'W', U: 'U', B: 'B', R: 'R', G: 'G' }
const NAMED: [RegExp, ManaColor[]][] = [
  ...Object.entries(GUILDS).map(([k, g]) => [new RegExp(`\\b${g.name}\\b`, 'i'), [...k] as ManaColor[]] as [RegExp, ManaColor[]]),
  ...Object.entries(SHARDS).map(([k, n]) => [new RegExp(`\\b${n}\\b`, 'i'), [...k] as ManaColor[]] as [RegExp, ManaColor[]]),
  [/\bmono[- ]?white\b|\bweenie white\b|\bwhite weenie\b/i, ['W']],
  [/\bmono[- ]?blue\b/i, ['U']],
  [/\bmono[- ]?black\b/i, ['B']],
  [/\bmono[- ]?red\b|\bred deck wins\b/i, ['R']],
  [/\bmono[- ]?green\b/i, ['G']],
]

/** Colors an archetype's name says ("Golgari", "UW", "Mono Black", "Red Deck Wins"), or null when it doesn't. */
export function colorsFromName(name: string): ManaColor[] | null {
  for (const [re, cs] of NAMED) if (re.test(name)) return ORDER.filter((c) => cs.includes(c))
  // MTGTop8's letter pairs: "UW Control", "UR Aggro", "BG Midrange".
  const pair = /^([WUBRG]{2,3})\s/.exec(name)
  if (pair) return ORDER.filter((c) => [...pair[1]].some((l) => LETTERS[l] === c))
  return null
}

/** The style an archetype's name says, or null. "The Rock" is a midrange deck whatever list it sits in. */
export function styleFromName(name: string): DeckStyle | null {
  if (/\bmidrange\b|\bthe rock\b/i.test(name)) return 'Midrange'
  if (/\bramp\b/i.test(name)) return 'Ramp'
  if (/\btempo\b/i.test(name)) return 'Tempo'
  if (/\baggro\b|\bweenie\b|\bred deck wins\b|\bburn\b|\bprowess\b|\bstompy\b/i.test(name)) return 'Aggro'
  if (/\bcontrol\b/i.test(name)) return 'Control'
  if (/\bcombo\b/i.test(name)) return 'Combo'
  return null
}
