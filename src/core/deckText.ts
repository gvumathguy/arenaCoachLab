import type { CardEntry, Deck } from './models'

/**
 * Arena's import format (port of deck_export.dart):
 *
 *     Deck
 *     4 Card Name
 *
 *     Sideboard
 *     2 Card Name
 *
 * Names only; Arena accepts them without set codes. Brawl puts the commander first.
 */
export function arenaDeckText(deck: Pick<Deck, 'cards' | 'sideboard' | 'format'>, commander?: string): string {
  const lines = (cards: CardEntry[] = []) =>
    cards.filter((c) => c.count > 0 && c.name.trim() && !c.name.startsWith('Unknown card #')).map((c) => `${c.count} ${c.name.trim()}`).join('\n')
  const main = lines(commander ? deck.cards.filter((c) => c.name !== commander) : deck.cards)
  const side = lines(deck.sideboard)
  const out = [...(commander ? ['Commander', `1 ${commander}`, ''] : []), 'Deck', ...(main ? [main] : [])]
  if (side) out.push('', 'Sideboard', side)
  return out.join('\n')
}

/** Letters, digits, spaces and dashes, then ".txt". */
export function deckFileName(name: string): string {
  const clean = name.replace(/[^A-Za-z0-9 -]/g, '').trim()
  return `${clean || 'deck'}.txt`
}

/**
 * Reads a pasted deck list (Arena's export, or plain "4 Card Name" lines;
 * set codes like "(DSK) 123" are dropped). Returns the main deck and sideboard.
 */
export function parseDeckText(text: string): { main: { name: string; count: number }[]; side: { name: string; count: number }[]; commander?: string } {
  const main = new Map<string, number>()
  const side = new Map<string, number>()
  let commander: string | undefined
  let section: 'main' | 'side' | 'commander' = 'main'
  let sawBlank = false
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.trim()
    if (!line) {
      if (main.size) sawBlank = true
      continue
    }
    const head = line.toLowerCase().replace(/:$/, '')
    if (head === 'deck' || head === 'main' || head === 'maindeck' || head === 'companion') {
      section = 'main'
      sawBlank = false
      continue
    }
    if (head === 'sideboard' || head === 'side') {
      section = 'side'
      continue
    }
    if (head === 'commander') {
      section = 'commander'
      continue
    }
    const m = /^(\d+)x?\s+(.+?)(?:\s+\([A-Za-z0-9]{2,6}\)\s*[\w-]*)?\s*$/.exec(line)
    if (!m) continue
    const count = Number(m[1])
    const name = m[2].trim()
    if (!count || !name) continue
    if (section === 'commander') {
      commander = name
      section = 'main'
      continue
    }
    // Arena's plain export puts the sideboard after a blank line with no heading.
    const target = section === 'side' || (sawBlank && section === 'main' && main.size > 0) ? side : main
    target.set(name, (target.get(name) ?? 0) + count)
  }
  const list = (m: Map<string, number>) => [...m].map(([name, count]) => ({ name, count }))
  return { main: list(main), side: list(side), commander }
}
