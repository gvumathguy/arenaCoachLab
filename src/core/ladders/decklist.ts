/**
 * Decklists for ladders that need one to enter, copied from the live app
 * (mtgArenaCoach `app/lib/core/services/ladder_decklist.dart` and the
 * decklist rules in `firestore.rules`). Pasted as Arena exports a deck:
 *
 *   Deck
 *   4 Lightning Strike (M19) 152
 *   20 Mountain (ANB) 115
 *
 *   Sideboard
 *   2 Abrade (DMU) 114
 *
 * Brawl decks start with a `Commander` section. A `Companion` section and an
 * `About` / `Name …` header are read too, as is the older export with no
 * headers, where a blank line splits the deck from the sideboard.
 * Pure: no React, no storage, no clock.
 */
import { sanitize } from '../coachQuota'
import type { LadderDecklist, LadderSettings } from '../models'
import { formatAt, isOver, modBy, started } from './rules'

export interface DecklistCard {
  count: number
  name: string
  set?: string
  number?: string
}

export interface ParsedDecklist {
  deck: DecklistCard[]
  sideboard: DecklistCard[]
  commander: DecklistCard[]
  companion: DecklistCard[]
  /** The name under About (Arena exports it for named decks). */
  deckName?: string
  /** Lines that aren't a header or a card. */
  unreadable: { line: number; text: string }[]
}

type Section = 'deck' | 'sideboard' | 'commander' | 'companion'

/** The longest decklist text kept (the live rules' cap). */
export const MAX_DECKLIST_TEXT = 12000

const CARD_LINE = /^(\d{1,3})x?\s+(.+?)(?:\s+\(([A-Za-z0-9_]{2,8})\)(?:\s+(\S+))?)?$/
const HEADERS: Record<string, Section> = {
  deck: 'deck', main: 'deck', maindeck: 'deck', 'main deck': 'deck', mainboard: 'deck',
  sideboard: 'sideboard', side: 'sideboard', commander: 'commander', commanders: 'commander', companion: 'companion',
}
/** No card or header line is anywhere near this long; longer ones are never matched (a pasted wall of text can't stall the page). */
const MAX_LINE = 120
function header(l: string): Section | undefined {
  if (l.length > MAX_LINE) return undefined
  let end = l.length
  while (end > 0 && (l[end - 1] === ':' || l[end - 1].trim() === '')) end--
  const key = l.slice(0, end).toLowerCase()
  return Object.hasOwn(HEADERS, key) ? HEADERS[key] : undefined
}

/** A paste over the size cap, said plainly ('' when it fits): never cut short and saved. */
export const decklistTextProblem = (text: string) => (text.length > MAX_DECKLIST_TEXT
  ? `This list is too long: ${text.length.toLocaleString('en-US')} characters, and a decklist takes up to ${MAX_DECKLIST_TEXT.toLocaleString('en-US')}.`
  : '')

const sum = (cs: readonly DecklistCard[]) => cs.reduce((n, c) => n + c.count, 0)
export const mainCount = (d: ParsedDecklist) => sum(d.deck)
export const sideCount = (d: ParsedDecklist) => sum(d.sideboard)
export const commanderCount = (d: ParsedDecklist) => sum(d.commander)
export const sectionCount = sum
const isEmpty = (d: ParsedDecklist) => !d.deck.length && !d.commander.length && !d.sideboard.length
const all = (d: ParsedDecklist) => [...d.commander, ...d.companion, ...d.deck, ...d.sideboard]

/** Reads `text` as Arena exports a deck. */
export function parseArenaDecklist(text: string): ParsedDecklist {
  const lines = text.replace(/\r\n?/g, '\n').split('\n')
  const headers = lines.some((l) => header(l.trim()))
  const out: Record<Section, DecklistCard[]> = { deck: [], sideboard: [], commander: [], companion: [] }
  const unreadable: ParsedDecklist['unreadable'] = []
  let name = ''
  let section: Section = 'deck'
  let inAbout = false
  let sawCards = false
  lines.forEach((raw, i) => {
    const l = raw.trim()
    if (!l) {
      // The older export: no headers, a blank line before the sideboard.
      if (!headers && sawCards && section === 'deck') section = 'sideboard'
      return
    }
    if (l.toLowerCase() === 'about') {
      inAbout = true
      return
    }
    const h = header(l)
    if (h) {
      section = h
      inAbout = false
      return
    }
    if (inAbout) {
      if (l.toLowerCase().startsWith('name ')) name = l.slice(5).trim()
      return
    }
    const m = l.length > MAX_LINE ? null : CARD_LINE.exec(l)
    const n = m ? Number(m[1]) : 0
    if (!m || n <= 0) {
      unreadable.push({ line: i + 1, text: l })
      return
    }
    sawCards = true
    const card: DecklistCard = { count: n, name: m[2].trim(), ...(m[3] ? { set: m[3].toUpperCase() } : {}), ...(m[4] ? { number: m[4] } : {}) }
    // The same card twice (two printings) counts together, under its first line.
    const list = out[section]
    const at = list.findIndex((c) => c.name.toLowerCase() === card.name.toLowerCase())
    if (at >= 0) list[at] = { ...list[at], count: list[at].count + n }
    else list.push(card)
  })
  return { ...out, ...(name ? { deckName: name } : {}), unreadable }
}

const line = (c: DecklistCard) => `${c.count} ${c.name}${c.set ? ` (${c.set})${c.number ? ` ${c.number}` : ''}` : ''}`

/** The list in Arena's export format (ready to import back into Arena). */
export function toArenaText(d: ParsedDecklist): string {
  const block = (title: string, cards: DecklistCard[]) => `${title}\n${cards.map(line).join('\n')}`
  return [
    ...(d.deckName ? [`About\nName ${d.deckName}`] : []),
    ...(d.commander.length ? [block('Commander', d.commander)] : []),
    ...(d.companion.length ? [block('Companion', d.companion)] : []),
    block('Deck', d.deck),
    ...(d.sideboard.length ? [block('Sideboard', d.sideboard)] : []),
  ].join('\n\n')
}

const BASICS = new Set(['plains', 'island', 'swamp', 'mountain', 'forest', 'wastes'].flatMap((b) => [b, `snow-covered ${b}`]))
export const isBasicLand = (name: string) => BASICS.has(name.trim().toLowerCase())

/** Cards whose own text lets a deck run more copies than usual, for when card text can't be looked up. */
const COPY_EXCEPTIONS: Record<string, number> = {
  'relentless rats': 999, 'rat colony': 999, 'persistent petitioners': 999, 'shadowborn apostle': 999, 'dragon\'s approach': 999,
  'slime against humanity': 999, 'hare apparent': 999, 'seven dwarves': 7, 'nazgûl': 9,
}
const NUMBER_WORDS: Record<string, number> = { two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10 }

/** How many copies a deck may run of `name` when its rules text is `rules` (unknown: the built-in list), `usual` being the format's limit. */
export function copyLimit(name: string, usual: number, rules = ''): number {
  if (isBasicLand(name)) return 999
  const known = COPY_EXCEPTIONS[name.trim().toLowerCase()]
  if (known !== undefined) return known
  const r = rules.toLowerCase()
  if (r.includes('a deck can have any number of cards named')) return 999
  const upTo = /a deck can have up to (\w+) cards named/.exec(r)
  if (upTo) return NUMBER_WORDS[upTo[1]] ?? (Number.parseInt(upTo[1], 10) || usual)
  return usual
}

export const isBrawlFormat = (format: string) => format.toLowerCase().includes('brawl')

/** The deck sizes `format` takes (main deck plus commander for Brawl). */
export function decklistSizeRule(format: string): string {
  if (format === 'Competitive Brawl') return '100 cards with the commander, one copy of each card except basic lands'
  if (format === 'Brawl') return '100 cards with the commander (60 for Standard Brawl), one copy of each card except basic lands'
  return 'At least 60 cards, a sideboard of up to 15, and no more than 4 copies of a card except basic lands'
}

const listed = (xs: string[]) => (xs.length <= 6 ? xs.join(', ') : `${xs.slice(0, 6).join(', ')} and ${xs.length - 6} more`)

/**
 * What's wrong with `d` for a ladder playing `format`, in plain words (empty:
 * it's a legal shape). Card legality is not checked (owner's decision, 2026-12-02): Arena only lets a player play a legal deck.
 */
export function decklistProblems(d: ParsedDecklist, format: string, rules: Record<string, string> = {}): string[] {
  if (isEmpty(d)) return ['Paste your decklist: in Arena, open the deck, then Export (it copies the list).']
  const out: string[] = []
  for (const u of d.unreadable.slice(0, 3)) {
    out.push(`Line ${u.line} isn’t a card line: “${u.text.length > 40 ? `${u.text.slice(0, 40)}…` : u.text}”. Lines look like “4 Card Name (SET) 123”.`)
  }
  if (d.unreadable.length > 3) out.push(`${d.unreadable.length - 3} more lines couldn’t be read.`)
  // Copies across the whole list (deck, sideboard, commander, companion).
  const copies = new Map<string, { name: string; n: number }>()
  for (const c of all(d)) {
    const k = c.name.toLowerCase()
    const seen = copies.get(k)
    if (seen) seen.n += c.count
    else copies.set(k, { name: c.name, n: c.count })
  }
  const over = (usual: number) => [...copies.values()].filter((c) => c.n > copyLimit(c.name, usual, rules[c.name]))
  if (isBrawlFormat(format)) {
    const total = mainCount(d) + commanderCount(d)
    if (!d.commander.length) out.push('Brawl decks need a Commander section with your commander.')
    else if (commanderCount(d) > 2) out.push(`The Commander section has ${commanderCount(d)} cards; it takes your commander (two only for partners).`)
    if (!(format === 'Brawl' ? [60, 100] : [100]).includes(total)) {
      out.push(`The deck has ${total} cards with the commander; ${format === 'Brawl' ? 'Brawl decks have 100 (60 for Standard Brawl)' : 'Competitive Brawl decks have 100'}.`)
    }
    if (sideCount(d) > 0) out.push('Brawl decks have no sideboard: take out the Sideboard section.')
    const many = over(1).map((c) => c.name)
    if (many.length) out.push(`Brawl decks run one copy of each card except basic lands: ${listed(many)}.`)
  } else {
    if (d.commander.length) out.push(`${format} decks have no commander: take out the Commander section.`)
    if (mainCount(d) < 60) out.push(`The deck has ${mainCount(d)} cards; ${format} decks need at least 60.`)
    if (sideCount(d) > 15) out.push(`The sideboard has ${sideCount(d)} cards; it takes up to 15.`)
    const many = over(4).map((c) => `${c.name} (${c.n})`)
    if (many.length) out.push(`More than 4 copies (deck and sideboard together): ${listed(many)}.`)
  }
  return out
}

/** A checked paste as it is saved: Arena's export format, cleaned and capped. */
export function makeDecklist(playerId: string, d: ParsedDecklist, format: string, at: string): LadderDecklist {
  const clean: ParsedDecklist = { ...d, ...(d.deckName ? { deckName: sanitize(d.deckName, 100) } : {}) }
  const commander = d.commander.length ? sanitize(d.commander.map((c) => c.name).join(' & '), 200) : ''
  return {
    playerId, text: sanitize(toArenaText(clean), MAX_DECKLIST_TEXT), format, main: mainCount(d), side: sideCount(d),
    ...(commander ? { commander } : {}), ...(clean.deckName ? { deckName: clean.deckName } : {}), submittedAt: at,
  }
}

/** "Mono-Red Aggro · 60 + 15" / "Commander: Atraxa · 100 cards". */
export function decklistSummary(d: LadderDecklist): string {
  const size = d.commander ? `${d.main + (d.commander.includes(' & ') ? 2 : 1)} cards` : `${d.main} + ${d.side}`
  const head = d.deckName ?? (d.commander ? `Commander: ${d.commander}` : '')
  return [head, size].filter(Boolean).join(' · ')
}

/** The format a decklist is for at `now`: the first until play starts, then the one being played. */
export const decklistFormatAt = (l: LadderSettings, now: number) => (started(l, now) ? formatAt(l, now) : l.format)

/** Reads every player's list: whoever runs the ladder (organizer, mods, admins), or everyone when lists are public. */
export const mayReadDecklists = (l: LadderSettings, viewerId: string, admin: boolean) => admin || modBy(l, viewerId) || !!l.decklistsPublic

/** A player sends a list while the season runs; replaces theirs only until play starts, or for a new phase's format. */
export function mayChangeDecklist(l: LadderSettings, mine: Pick<LadderDecklist, 'format'> | null | undefined, now: number): boolean {
  if (isOver(l, now)) return false
  return !mine || !started(l, now) || mine.format !== decklistFormatAt(l, now)
}
