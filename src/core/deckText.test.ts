import { expect, it } from 'vitest'
import { arenaDeckText, deckFileName } from './deckText'

const deck = {
  format: 'Standard' as const,
  cards: [
    { name: 'Lightning Strike', count: 4, colors: [], type: 'spell' as const },
    { name: 'Unknown card #5', count: 1, colors: [], type: 'other' as const },
    { name: 'Mountain', count: 20, colors: [], type: 'land' as const },
  ],
  sideboard: [{ name: 'Abrade', count: 2, colors: [], type: 'spell' as const }],
}

it('writes Arena import text, leaving unknown cards out', () => {
  expect(arenaDeckText(deck)).toBe('Deck\n4 Lightning Strike\n20 Mountain\n\nSideboard\n2 Abrade')
  expect(arenaDeckText({ ...deck, sideboard: [] }, 'Mountain')).toBe('Commander\n1 Mountain\n\nDeck\n4 Lightning Strike')
})

it('makes safe file names', () => {
  expect(deckFileName('Mono Red: v2!')).toBe('Mono Red v2.txt')
  expect(deckFileName('???')).toBe('deck.txt')
})
