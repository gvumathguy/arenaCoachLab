import { MANA_ORDER, type CardEntry, type Deck, type ManaColor } from '../models'
import { IMPACT_GAP, MIN_DRAWN_ADVICE, type DeckCardStat } from './deckCards'
import { COMBOS, GUILDS, THEMES, type Theme } from './deckStrategyCatalog'

/**
 * A deck's plan and the cards it is built around, so suggestions never say to cut the pieces
 * that make the deck work. Port of the live app's deck_strategy.dart: read from the list (types,
 * subtypes, mana value, copies), the Brawl commander, a catalog of well-known synergy cards
 * (the bundled card list has no rules text) and the deck's own game stats.
 */

/** Why a card is protected, most central first. */
export const KEY_ROLES = ['kept', 'commander', 'combo', 'engine', 'tribal', 'winCondition', 'playset', 'performer', 'workhorse', 'manaBase'] as const
export type KeyRole = (typeof KEY_ROLES)[number]

export interface KeyCard {
  name: string
  role: KeyRole
  /** Short phrase: "your commander", "a payoff for your graveyard plan". */
  why: string
  theme?: string
}

export interface DeckStrategy {
  /** "Golgari", "Mono-red", "Four-color", "Colorless". */
  colors: string
  style: 'aggro' | 'midrange' | 'control' | 'combo' | 'ramp'
  themes: string[]
  /** Protected cards by name, most central first. */
  keys: Map<string, KeyCard>
  /** The pieces the plan runs on (commander, combo, payoffs, finishers). */
  engines: string[]
  tribe?: string
  /** "Golgari graveyard midrange". */
  plan: string
  isKey(name: string): boolean
  /** The key cards worth showing (not the mana base), most central first. */
  shown: KeyCard[]
  /** Why a card that isn't key is a fair cut. */
  flexibleSlot: string
  /** What to do about a key card that underperforms (`stuck`: it sits in hand) instead of cutting it. */
  support(name: string, stuck?: boolean): string
}

/** Creature types too common to mean a tribal plan. */
const NOT_TRIBES = new Set(['Human'])

export function colorName(colors: readonly ManaColor[]): string {
  const c = MANA_ORDER.filter((x) => colors.includes(x)).join('')
  if (!c) return 'Colorless'
  // The catalog keys guilds in its own letter order; match on the set of letters.
  const hit = Object.entries(GUILDS).find(([k]) => k.length === c.length && [...k].every((x) => c.includes(x)))
  return hit?.[1] ?? (c.length === 4 ? 'Four-color' : 'Five-color')
}

const isRock = (name: string, mana: Theme) => mana.enablers.includes(name) || name.endsWith(' Signet') || name.startsWith('Talisman of ')

export interface StrategyInput {
  /** The deck's per-card numbers and the games behind them. */
  stats?: readonly DeckCardStat[]
  games?: number
  /** Cards the player marked Keep. */
  keep?: Iterable<string>
  /** A card's type line (for subtypes and equipment), when the card list knows it. */
  typeLine?: (c: CardEntry) => string | undefined
  manaValue?: (c: CardEntry) => number | undefined
}

export function deckStrategy(deck: Pick<Deck, 'cards' | 'colors'>, input: StrategyInput = {}): DeckStrategy {
  const { stats = [], games = 0 } = input
  const entry = new Map<string, CardEntry>()
  const counts = new Map<string, number>()
  for (const c of deck.cards) {
    if (c.commander) continue
    counts.set(c.name, (counts.get(c.name) ?? 0) + c.count)
    if (!entry.has(c.name)) entry.set(c.name, c)
  }
  const commanders = deck.cards.filter((c) => c.commander)
  for (const c of commanders) entry.set(c.name, c)
  const commanderNames = commanders.map((c) => c.name)
  const typeLine = (n: string) => (entry.get(n) ? input.typeLine?.(entry.get(n)!) ?? '' : '').split(' // ')[0]
  const subtypes = (n: string) => typeLine(n).split(/\s[-—]\s/)[1]?.trim().split(/\s+/).filter(Boolean) ?? []
  const mv = (n: string) => { const c = entry.get(n); return c ? c.manaValue ?? input.manaValue?.(c) ?? 0 : 0 }
  const isCreature = (n: string) => entry.get(n)?.type === 'creature'
  const kind = (n: string) => entry.get(n)?.kind
  const names = [...counts.keys()]
  const lands = names.filter((n) => entry.get(n)!.type === 'land')
  const spells = names.filter((n) => entry.get(n)!.type !== 'land')
  const size = [...counts.values()].reduce((a, b) => a + b, 0)
  const singleton = commanderNames.length > 0 || ([...counts.entries()].every(([n, v]) => v === 1 || entry.get(n)!.type === 'land') && size >= 58)
  const copies = (ns: readonly string[]) => ns.reduce((s, n) => s + (counts.get(n) ?? 0), 0)
  const spellCopies = copies(spells)

  const keys = new Map<string, KeyCard>()
  const add = (name: string, role: KeyRole, why: string, theme?: string) => {
    const old = keys.get(name)
    if (!old || KEY_ROLES.indexOf(role) < KEY_ROLES.indexOf(old.role)) keys.set(name, { name, role, why, ...(theme ? { theme } : {}) })
  }
  for (const k of input.keep ?? []) add(k, 'kept', 'you marked it Keep')
  for (const c of commanderNames) add(c, 'commander', 'your commander')

  // Combos: every piece present.
  const has = (p: string) => counts.has(p) || commanderNames.includes(p)
  const combos = COMBOS.filter((combo) => combo.every(has))
  for (const combo of combos) for (const p of combo) add(p, 'combo', `part of your ${combo.join(' + ')} combo`, 'combo')

  // Catalog themes: active with enough pieces, or when the commander pays them off.
  const themes: string[] = []
  const active: Theme[] = []
  const manaTheme = THEMES.find((t) => t.id === 'mana')!
  for (const t of THEMES) {
    const equip = (n: string) => t.id === 'equipment' && typeLine(n).includes('Equipment')
    const inDeck = spells.filter((n) => t.enablers.includes(n) || t.payoffs.includes(n) || (t.id === 'mana' && isRock(n, manaTheme)) || equip(n) || (t.id === 'graveyard' && typeLine(n).includes('Lhurgoyf')))
    const payoffs = inDeck.filter((n) => t.payoffs.includes(n) || equip(n))
    const n = singleton ? inDeck.length : copies(inDeck)
    const commanderPays = commanderNames.some((c) => t.payoffs.includes(c))
    // Ramp needs a real package of rocks and dorks: a playset of mana elves is just a curve.
    let on = commanderPays || n >= (singleton ? 5 : t.id === 'mana' ? 8 : 6)
    if (t.id === 'spells') {
      const cheap = spells.filter((s) => (kind(s) === 'instant' || kind(s) === 'sorcery') && mv(s) <= 2)
      on = payoffs.length > 0 && copies(payoffs) >= (singleton ? 3 : 4) && copies(cheap) * 3 >= spellCopies
      if (on) for (const s of cheap) add(s, 'engine', 'a cheap spell that triggers your spells payoffs', t.label)
    } else if (t.id === 'equipment') {
      on = copies(payoffs) >= (singleton ? 5 : 4) || (counts.has('Stoneforge Mystic') && payoffs.length > 0)
    } else if (t.id !== 'mana' && !commanderPays) {
      // Both halves (or several payoffs) make it a plan.
      on = on && payoffs.length > 0
    }
    if (!on) continue
    active.push(t)
    if (t.id !== 'mana') themes.push(t.label)
    for (const p of inDeck) {
      const payoff = payoffs.includes(p)
      add(p, 'engine', t.id === 'mana' ? 'mana acceleration for your ramp plan' : t.id === 'equipment' ? (payoff ? 'one of your equipment' : 'it finds or powers up your equipment') : `${payoff ? 'a payoff' : 'an enabler'} for your ${t.label} plan`, t.label)
    }
  }

  // Tribal: one creature type across most of the creatures.
  const creatures = spells.filter(isCreature)
  const creatureCopies = singleton ? creatures.length : copies(creatures)
  const byType = new Map<string, number>()
  for (const n of creatures) for (const s of subtypes(n)) if (!NOT_TRIBES.has(s)) byType.set(s, (byType.get(s) ?? 0) + (singleton ? 1 : counts.get(n)!))
  let tribe: string | undefined
  const top = [...byType.entries()].sort((a, b) => b[1] - a[1])[0]
  if (top && (singleton ? top[1] >= 10 && top[1] * 100 >= creatureCopies * 35 : top[1] >= 8 && top[1] * 10 >= creatureCopies * 4)) {
    tribe = top[0]
    themes.unshift(`${tribe} tribal`)
    for (const n of spells) if (subtypes(n).includes(tribe)) add(n, 'tribal', `one of your ${tribe}s`, 'tribal')
  }

  // Finishers: the biggest threats (creatures and planeswalkers at 4 mana or more).
  const threats = spells
    .filter((n) => (isCreature(n) || kind(n) === 'planeswalker') && mv(n) >= 4 && (singleton || (counts.get(n) ?? 0) >= 2))
    .sort((a, b) => mv(b) - mv(a) || (counts.get(b) ?? 0) - (counts.get(a) ?? 0))
  for (const n of threats.slice(0, 2)) add(n, 'winCondition', 'one of your finishers')

  if (!singleton) for (const n of spells) if ((counts.get(n) ?? 0) >= 4) add(n, 'playset', 'a full playset: the deck is built around it')

  // The deck's own games: cards that perform when drawn, and cards cast in most games.
  for (const r of stats) {
    if (!counts.has(r.card) && !commanderNames.includes(r.card)) continue
    if (entry.get(r.card)?.type === 'land') continue
    if (r.drawn >= MIN_DRAWN_ADVICE && ((r.impact != null && r.impact >= IMPACT_GAP) || (r.winRateDrawn != null && r.winRateDrawn >= 0.6))) {
      add(r.card, 'performer', `you win ${Math.round((r.winRateDrawn ?? 0) * 100)}% of games you draw it`)
    }
    if (games >= 5 && r.castGames * 2 >= games) add(r.card, 'workhorse', `you cast it in ${r.castGames} of ${games} games`)
  }
  for (const n of lands) add(n, 'manaBase', 'part of your mana base')

  const avg = spellCopies ? spells.reduce((s, n) => s + mv(n) * counts.get(n)!, 0) / spellCopies : 0
  const creatureShare = spellCopies ? copies(creatures) / spellCopies : 0
  const style: DeckStrategy['style'] = combos.length ? 'combo' : active.some((t) => t.id === 'mana') ? 'ramp' : avg <= 2.4 && creatureShare >= 0.45 ? 'aggro' : creatureShare < 0.25 ? 'control' : 'midrange'

  const sorted = [...keys.values()].sort((a, b) => KEY_ROLES.indexOf(a.role) - KEY_ROLES.indexOf(b.role))
  const central: KeyRole[] = ['commander', 'combo', 'engine', 'tribal', 'winCondition']
  const rank = (n: string) => {
    const k = keys.get(n)!
    const payoff = THEMES.some((t) => t.payoffs.includes(n)) || typeLine(n).includes('Equipment')
    return KEY_ROLES.indexOf(k.role) * 2 + (payoff || k.role !== 'engine' ? 0 : 1)
  }
  const engines = sorted.filter((k) => central.includes(k.role) && entry.get(k.name)?.type !== 'land').map((k) => k.name).sort((a, b) => rank(a) - rank(b)).slice(0, 3)
  const colors = colorName(commanders.length ? commanders.flatMap((c) => c.colors) : deck.colors)
  const plan = [colors, ...themes, style].join(' ')
  const ordered = new Map(sorted.map((k) => [k.name, k]))

  return {
    colors, style, themes, keys: ordered, engines, tribe, plan,
    isKey: (name) => ordered.has(name),
    shown: sorted.filter((k) => k.role !== 'manaBase'),
    flexibleSlot: `It isn't one of the key pieces of your ${plan} plan.`,
    support(name, stuck = false) {
      const k = ordered.get(name)
      if (!k) return ''
      const theme = THEMES.find((t) => t.label === k.theme)
      const what = k.role === 'kept' ? 'You marked it Keep, so it stays'
        : k.role === 'commander' ? "It's your commander, so build around it"
        : k.role === 'combo' ? `It's ${k.why}, so keep it`
        : k.role === 'manaBase' ? "It's part of your mana base"
        : `Keep it: it's ${k.why}`
      const how = stuck
        ? k.role === 'commander' ? 'add more cheap ramp so you can cast it on time'
          : k.role === 'combo' ? 'add ways to find the other pieces and hold it until you can go off'
          : k.role === 'winCondition' ? 'add ramp or cheaper early plays so you reach it'
          : theme?.support ?? 'look at when you could have cast it, and lower the curve around it'
        : k.role === 'commander' ? 'protect it and cast it when it can stick'
          : k.role === 'combo' ? 'add ways to find and protect the pieces'
          : k.role === 'tribal' ? `play it when it adds to a board of ${tribe}s`
          : k.role === 'winCondition' ? 'back it up with protection or removal for their answers'
          : k.role === 'playset' ? 'review when you cast it before trimming it'
          : theme?.support ?? 'look at how you sequence it'
      return `${what}: ${how}.`
    },
  }
}
