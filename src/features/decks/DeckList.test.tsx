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

it('a Brawl deck shows its commander first, apart from the other creatures', () => {
  const deck: Deck = { id: 'b', name: 'B', format: 'Brawl', colors: [], cards: [{ ...card('The Commander', 1, 'creature'), commander: true }, card('Bear', 30, 'creature'), card('Forest', 39, 'land')] }
  expect(renderList(deck)).toEqual(['Commander', 'Creatures 30', 'Lands 39'])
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

it('renames Explorer to Pioneer and turns per-format ranks into the two ladders in data saved by older builds', () => {
  const m = migrate({ decks: [{ id: 'a', name: 'A', format: 'Explorer' as never, colors: [], cards: [] }], matches: [], ranks: [{ format: 'Explorer', tier: 'Gold', step: 1 }, { format: 'Standard', tier: 'Diamond', step: 2 }, { format: 'Limited', tier: 'Silver', step: 3 }] as never })
  expect(m.decks[0].format).toBe('Pioneer')
  expect(m.ranks.map((r) => `${r.ladder} ${r.tier} ${r.level}`).sort()).toEqual(['Constructed Diamond 2', 'Limited Silver 3'])
})

it('shows each card’s real mana cost as pips; lands show none', () => {
  const deck: Deck = {
    id: 'd', name: 'D', format: 'Standard', colors: [],
    cards: [
      { name: 'Beza, the Bounding Spring', count: 1, colors: ['W'], type: 'creature', manaCost: '{2}{W}{W}' },
      { name: 'Plains', count: 20, colors: [], type: 'land' },
    ],
  }
  renderList(deck)
  const cost = screen.getByRole('img', { name: /Mana cost/ })
  expect(cost).toHaveAccessibleName('Mana cost: 2 generic, White, White')
  expect(cost.querySelectorAll('.mana-sym')).toHaveLength(3)
  expect(cost.querySelector('.mana-sym--generic')?.textContent).toBe('2')
  expect(screen.getAllByRole('img', { name: /Mana cost/ })).toHaveLength(1)
})

it('looks up the cost from the card list when a saved card has none', () => {
  const deck: Deck = { id: 'd', name: 'D', format: 'Standard', colors: [], cards: [{ name: 'Lightning Strike', count: 4, colors: ['R'], type: 'spell', kind: 'instant' }] }
  renderList(deck, new InMemoryCardService([{ grpId: 1, name: 'Lightning Strike', colors: ['R'], manaCost: '{1}{R}' }]))
  expect(screen.getByRole('img', { name: /Mana cost/ })).toHaveAccessibleName('Mana cost: 1 generic, Red')
})

it('puts the mana cost after the card name, at the right of the row', () => {
  renderList({ id: 'd', name: 'D', format: 'Standard', colors: [], cards: [{ name: 'Beza, the Bounding Spring', count: 1, colors: ['W'], type: 'creature', manaCost: '{2}{W}{W}' }] })
  const row = screen.getByText('Beza, the Bounding Spring').closest('li')!
  const order = [...row.children].map((el) => el.className.split(' ')[0])
  expect(order).toEqual(['decklist__n', 'decklist__name', 'mana-cost'])
})

it('draws generic, X and hybrid pips: centered text, two halves for hybrid, gray and white kept apart', async () => {
  const { PIP_GENERIC, PIP_WHITE } = await import('./DeckList')
  renderList({ id: 'd', name: 'D', format: 'Standard', colors: [], cards: [{ name: 'Mix', count: 1, colors: ['G', 'W'], type: 'spell', kind: 'sorcery', manaCost: '{X}{G/W}{W}' }] })
  const syms = [...document.querySelectorAll('svg.mana-sym')]
  expect(syms).toHaveLength(3)
  const x = syms[0].querySelector('text')!
  expect(x.textContent).toBe('X')
  expect(x.getAttribute('text-anchor')).toBe('middle')
  expect(x.getAttribute('dominant-baseline')).toBe('central')
  expect(syms[1].querySelectorAll('path')).toHaveLength(2)
  expect(syms[2].getAttribute('data-fill')).toBe(PIP_WHITE)
  expect(PIP_GENERIC).not.toBe(PIP_WHITE)
})
