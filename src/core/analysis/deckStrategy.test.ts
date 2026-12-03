import { describe, expect, it } from 'vitest'
import type { CardEntry, Deck } from '../models'
import type { DeckCardStat } from './deckCards'
import { colorName, deckStrategy } from './deckStrategy'

const card = (name: string, count: number, type: CardEntry['type'], manaValue = 2, x: Partial<CardEntry> = {}): CardEntry => ({ name, count, colors: ['G'], type, manaValue, ...x })
const TYPES: Record<string, string> = { 'Wood Elf': 'Creature - Elf Druid', 'Glade Elf': 'Creature - Elf Druid', 'Elf Lord': 'Creature - Elf Druid', 'Big Wurm': 'Creature - Wurm' }
const typeLine = (c: CardEntry) => TYPES[c.name]
const stat = (card: string, x: Partial<DeckCardStat>): DeckCardStat => ({ card, available: 0, drawn: 0, winRateDrawn: null, notDrawn: 0, winRateNotDrawn: null, impact: null, opened: 0, winRateOpened: null, castGames: 0, winRateCast: null, casts: 0, stuck: 0, ...x })

const elves: Pick<Deck, 'cards' | 'colors'> = {
  colors: ['G'],
  cards: [
    card('Wood Elf', 4, 'creature', 1), card('Glade Elf', 4, 'creature', 1), card('Elf Lord', 3, 'creature', 3),
    card('Big Wurm', 2, 'creature', 6), card('Filler Bear', 3, 'creature', 2), card('Giant Growth', 3, 'spell', 1, { kind: 'instant' }), card('Forest', 22, 'land', 0),
  ],
}

describe('deckStrategy', () => {
  const s = deckStrategy(elves, { typeLine })

  it('names the plan from colors, themes and style', () => {
    expect(s.tribe).toBe('Elf')
    expect(s.plan).toBe('Mono-green Elf tribal aggro')
  })

  it('protects tribe members, finishers, playsets and the mana base, and nothing else', () => {
    expect(s.keys.get('Elf Lord')).toMatchObject({ role: 'tribal', why: 'one of your Elfs' })
    expect(s.keys.get('Big Wurm')?.role).toBe('winCondition')
    expect(s.keys.get('Forest')?.role).toBe('manaBase')
    expect(s.isKey('Filler Bear')).toBe(false)
    expect(s.isKey('Giant Growth')).toBe(false)
    expect(s.shown.map((k) => k.name)).not.toContain('Forest')
  })

  it('a card the player marked Keep is key above every other reason', () => {
    const kept = deckStrategy(elves, { typeLine, keep: ['Filler Bear', 'Wood Elf'] })
    expect(kept.keys.get('Filler Bear')).toMatchObject({ role: 'kept', why: 'you marked it Keep' })
    expect(kept.keys.get('Wood Elf')?.role).toBe('kept')
    expect(kept.shown[0].role).toBe('kept')
  })

  it('cards that win when drawn (5+ games) or are cast in half the games are key', () => {
    const p = deckStrategy(elves, { typeLine, games: 10, stats: [stat('Filler Bear', { drawn: 5, winRateDrawn: 0.8, impact: 0.2 }), stat('Giant Growth', { drawn: 6, winRateDrawn: 0.5, impact: 0, castGames: 5 })] })
    expect(p.keys.get('Filler Bear')).toMatchObject({ role: 'performer', why: 'you win 80% of games you draw it' })
    expect(p.keys.get('Giant Growth')).toMatchObject({ role: 'workhorse', why: 'you cast it in 5 of 10 games' })
    const few = deckStrategy(elves, { typeLine, games: 10, stats: [stat('Filler Bear', { drawn: 4, winRateDrawn: 1, impact: 0.5 })] })
    expect(few.isKey('Filler Bear')).toBe(false)
  })

  it('a whole combo in the list is key; half of one is not', () => {
    const combo = (cards: CardEntry[]) => deckStrategy({ colors: ['B'], cards: [...cards, card('Swamp', 24, 'land', 0)] })
    const both = combo([card("Witch's Oven", 2, 'spell', 1), card('Cauldron Familiar', 2, 'creature', 1)])
    expect(both.style).toBe('combo')
    expect(both.keys.get('Cauldron Familiar')).toMatchObject({ role: 'combo', why: "part of your Witch's Oven + Cauldron Familiar combo" })
    expect(combo([card("Witch's Oven", 2, 'spell', 1)]).isKey("Witch's Oven")).toBe(false)
  })

  it('Brawl: the commander is key and names the colors', () => {
    const b = deckStrategy({ colors: ['G', 'W'], cards: [card('Leader', 1, 'creature', 4, { commander: true, colors: ['G', 'W'] }), card('Filler Bear', 1, 'creature'), card('Forest', 1, 'land', 0)] })
    expect(b.keys.get('Leader')?.role).toBe('commander')
    expect(b.colors).toBe('Selesnya')
    expect(b.support('Leader', true)).toBe("It's your commander, so build around it: add more cheap ramp so you can cast it on time.")
  })

  it('says what to do about a key card instead of cutting it', () => {
    expect(s.support('Elf Lord')).toBe("Keep it: it's one of your Elfs: play it when it adds to a board of Elfs.")
    expect(s.flexibleSlot).toBe("It isn't one of the key pieces of your Mono-green Elf tribal aggro plan.")
  })
})

it('colorName', () => {
  expect([colorName([]), colorName(['R']), colorName(['G', 'B']), colorName(['W', 'U', 'B', 'R']), colorName(['W', 'U', 'B', 'R', 'G'])]).toEqual(['Colorless', 'Mono-red', 'Golgari', 'Four-color', 'Five-color'])
})
