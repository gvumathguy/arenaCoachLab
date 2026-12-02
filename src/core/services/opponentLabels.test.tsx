import { act, renderHook, waitFor } from '@testing-library/react'
import type { ReactNode } from 'react'
import { describe, expect, it, vi } from 'vitest'
import type { CardInfo } from '../cards/cardInfo'
import type { ManaColor, MatchResult } from '../models'
import { createFakeServices, ServicesProvider, useMatches } from './appServices'
import { InMemoryCardService } from './cardService'
import { InMemoryDeckRepository } from './deckRepository'

const card = (grpId: number, name: string, typeLine: string, manaValue: number, colors: string): CardInfo => ({ grpId, name, typeLine, manaValue, colors: [...colors] as ManaColor[] })
const CARDS = [
  card(3, 'Glissa Sunslayer', 'Legendary Creature - Phyrexian Zombie Elf', 3, 'BG'),
  card(4, 'Mosswood Dreadknight', 'Creature - Human Knight', 2, 'G'),
  card(5, 'Sheoldred, the Apocalypse', 'Legendary Creature - Phyrexian Praetor', 4, 'B'),
  card(6, 'Tear Asunder', 'Instant', 2, 'G'),
  card(12, 'Llanowar Elves', 'Creature - Elf Druid', 1, 'G'),
  card(13, 'Invoke Despair', 'Sorcery', 4, 'B'),
]
/** A card list that loads when the test says so, and can take a later batch (as Scryfall lookups do). */
class SlowCards extends InMemoryCardService {
  private done!: () => void
  private readonly loading = new Promise<void>((r) => { this.done = r })
  asked = vi.fn()
  ready = () => { this.asked(); return this.loading }
  load() { this.add(CARDS); this.done() }
  batch() { this.add([card(99, 'Shock', 'Instant', 1, 'R')]) }
}
const GAME: MatchResult = { id: 'g', matchId: 'g', deckId: 'mine', playedAt: '2026-11-01T10:00:00Z', won: true, opponentColors: ['B', 'G'], opponentCards: CARDS.map((c) => c.name), onPlay: true, turns: 7 }

function setup() {
  const cards = new SlowCards()
  const services = { ...createFakeServices({ stepMs: 0, delayMs: 0 }), cards, decks: new InMemoryDeckRepository([{ id: 'mine', name: 'Mine', format: 'Pioneer', colors: ['R'], cards: [] }], [GAME]) }
  const wrapper = ({ children }: { children: ReactNode }) => <ServicesProvider services={services}>{children}</ServicesProvider>
  return { cards, wrapper }
}

describe('useMatches: opponent labels and the card list', () => {
  it('does not start the card list load while the page mounts, only once it is idle', async () => {
    const { cards, wrapper } = setup()
    renderHook(() => useMatches(), { wrapper })
    expect(cards.asked).not.toHaveBeenCalled()
    await waitFor(() => expect(cards.asked).toHaveBeenCalledTimes(1))
  })

  it('labels once when the list has loaded, and not again for every later batch of cards', async () => {
    const { cards, wrapper } = setup()
    const { result } = renderHook(() => useMatches(), { wrapper })
    await waitFor(() => expect(cards.asked).toHaveBeenCalled())
    expect(result.current[0].opponentDeckType).toBeUndefined()
    await act(async () => { cards.load() })
    await waitFor(() => expect(result.current[0].opponentDeckType).toBe('Green-Black Midrange'))
    const labelled = result.current
    await act(async () => { cards.batch(); cards.batch() })
    expect(result.current).toBe(labelled)
  })

  it('a page opened after the list loaded shows the type at once (no colors first)', async () => {
    const { cards, wrapper } = setup()
    const first = renderHook(() => useMatches(), { wrapper })
    await waitFor(() => expect(cards.asked).toHaveBeenCalled())
    await act(async () => { cards.load() })
    await waitFor(() => expect(first.result.current[0].opponentDeckType).toBe('Green-Black Midrange'))
    first.unmount()
    const second = renderHook(() => useMatches(), { wrapper })
    expect(second.result.current[0].opponentDeckType).toBe('Green-Black Midrange')
  })
})
