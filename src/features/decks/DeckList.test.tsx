import { render, screen } from '@testing-library/react'
import { expect, it } from 'vitest'
import { createFakeServices, ServicesProvider } from '../../core/services/appServices'
import { InMemoryCardService } from '../../core/services/cardService'
import { spellKind } from '../../core/cards/cardInfo'
import { migrate } from '../../core/services/deckRepository'
import type { Deck } from '../../core/models'
import { DeckList } from './DeckList'

const card = (name: string, count: number, type: 'creature' | 'spell' | 'land' | 'other', kind?: 'instant' | 'sorcery' | 'artifact') => ({ name, count, colors: [], type, kind })

function renderList(deck: Deck, cards = new InMemoryCardService()) {
  render(<ServicesProvider services={{ ...createFakeServices(), cards }}><DeckList deck={deck} /></ServicesProvider>)
  return screen.getAllByRole('heading', { level: 3 }).map((h) => h.textContent)
}

it('splits spells by type, shows only groups with cards, and keeps the sideboard whole', () => {
  const deck: Deck = {
    id: 'd', name: 'D', format: 'Standard', colors: [],
    cards: [card('Bear', 4, 'creature'), card('Shock', 4, 'spell', 'instant'), card('Rift', 2, 'spell', 'sorcery'), card('Old Saved Spell', 1, 'spell'), card('Mountain', 20, 'land')],
    sideboard: [card('Abrade', 2, 'spell', 'instant'), card('Totem', 1, 'other', 'artifact')],
  }
  expect(renderList(deck)).toEqual(['Creatures 4', 'Instants 4', 'Sorceries 2', 'Other 1', 'Lands 20', 'Sideboard 3'])
})

it('groups a saved card with no kind by its type line from the card list', () => {
  const deck: Deck = { id: 'd', name: 'D', format: 'Standard', colors: [], cards: [card('The Wandering Rescuer', 1, 'spell'), card('Jace, Visionary', 2, 'spell')] }
  const cards = new InMemoryCardService([
    { grpId: 1, name: 'The Wandering Rescuer', colors: [], typeLine: 'Battle — Siege' },
    { grpId: 2, name: 'Jace, Visionary', colors: ['U'], typeLine: 'Legendary Planeswalker — Jace' },
  ])
  expect(renderList(deck, cards)).toEqual(['Planeswalkers 2', 'Battles 1'])
})

it('reads the spell type from a type line', () => {
  expect(spellKind('Instant')).toBe('instant')
  expect(spellKind('Kindred Sorcery — Elf')).toBe('sorcery')
  expect(spellKind('Legendary Enchantment Artifact')).toBe('enchantment')
  expect(spellKind('Artifact — Vehicle')).toBe('artifact')
  expect(spellKind('Artifact Creature — Golem')).toBeUndefined()
  expect(spellKind('Artifact Land')).toBeUndefined()
  expect(spellKind('Sorcery // Instant')).toBe('sorcery')
})

it('renames Explorer to Pioneer in data saved by older builds', () => {
  const m = migrate({ decks: [{ id: 'a', name: 'A', format: 'Explorer' as never, colors: [], cards: [] }], matches: [], ranks: [{ format: 'Explorer' as never, tier: 'Gold', step: 1 }] })
  expect(m.decks[0].format).toBe('Pioneer')
  expect(m.ranks[0].format).toBe('Pioneer')
})

it('gives each card a pip in its own colors: one color, a split for multicolor, gray for colorless, none for lands', async () => {
  const { pipFill } = await import('./DeckList')
  expect(pipFill({ name: 'a', count: 1, colors: ['R'], type: 'creature' })).toBe('#B3261E')
  expect(pipFill({ name: 'b', count: 1, colors: ['U', 'W'], type: 'spell' })).toMatch(/^conic-gradient\(#F4ECD0 0deg 180deg, #4B9FE0 180deg 360deg\)$/)
  expect(pipFill({ name: 'c', count: 1, colors: [], type: 'other' })).toBe('#B9B4AA')
  expect(pipFill({ name: 'd', count: 1, colors: [], type: 'land' })).toBeUndefined()
  renderList({ id: 'd', name: 'D', format: 'Standard', colors: [], cards: [card('Bear', 4, 'creature')] })
  expect(screen.getByRole('img', { name: 'Colorless' })).toBeInTheDocument()
})
