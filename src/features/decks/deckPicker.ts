import type { Deck, Format } from '../../core/models'

export type FormatFilter = Format | 'All'

/** Formats the deck picker offers, in order. Brawl decks live in the Brawl section. */
export const PICKER_FORMATS: Format[] = ['Standard', 'Historic', 'Pioneer', 'Timeless', 'Other', 'Limited']

const isPickerFormat = (f: string | null): f is Format => PICKER_FORMATS.includes(f as Format)

/** Formats that have decks, with how many, in picker order. */
export function formatCounts(decks: Deck[]): { format: Format; count: number }[] {
  return PICKER_FORMATS.map((format) => ({ format, count: decks.filter((d) => d.format === format).length })).filter((c) => c.count > 0)
}

/**
 * The format chip to show for the `fmt` URL value and the open deck. Unknown or
 * missing values mean All; a format that doesn't hold the open deck gives way to
 * the deck's own, so the open deck is always in the strip.
 */
export function effectiveFormat(param: string | null, deck: Deck): FormatFilter {
  if (!isPickerFormat(param)) return 'All'
  return param === deck.format ? param : deck.format
}

export function inFormat(decks: Deck[], f: FormatFilter): Deck[] {
  return f === 'All' ? decks : decks.filter((d) => d.format === f)
}

/** Decks whose name contains the query (trimmed, any case), grouped by format in picker order. */
export function searchGrouped(decks: Deck[], query: string): { format: Format; decks: Deck[] }[] {
  const q = query.trim().toLowerCase()
  const hits = decks.filter((d) => d.name.toLowerCase().includes(q))
  return PICKER_FORMATS.map((format) => ({ format, decks: hits.filter((d) => d.format === format) })).filter((g) => g.decks.length > 0)
}
