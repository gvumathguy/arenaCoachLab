import { expect, it } from 'vitest'
import { arenaDeckText, deckFileName, parseDeckText } from './deckText'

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

it('reads pasted lists in several shapes', () => {
  expect(parseDeckText('Deck\n4 Lightning Strike (DMU) 144\n4x Shock\n\nSideboard\n2 Abrade')).toEqual({
    main: [{ name: 'Lightning Strike', count: 4 }, { name: 'Shock', count: 4 }],
    side: [{ name: 'Abrade', count: 2 }],
    commander: undefined,
  })
  // Arena's plain export: a blank line starts the sideboard.
  expect(parseDeckText('4 A\n2 B\n\n1 C').side).toEqual([{ name: 'C', count: 1 }])
  expect(parseDeckText('Commander\n1 Kinnan\n\nDeck\n1 Island').commander).toBe('Kinnan')
  expect(parseDeckText('garbage line\n').main).toEqual([])
})

it('round-trips its own export', () => {
  const back = parseDeckText(arenaDeckText(deck))
  expect(back.main).toEqual([{ name: 'Lightning Strike', count: 4 }, { name: 'Mountain', count: 20 }])
  expect(back.side).toEqual([{ name: 'Abrade', count: 2 }])
})
