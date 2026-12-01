import { act, fireEvent, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import { createFakeServices, ServicesProvider } from '../core/services/appServices'
import { InMemoryCardService } from '../core/services/cardService'
import { CardName, HOVER_DELAY_MS } from './CardName'

function renderName(name: string) {
  const services = { ...createFakeServices(), cards: new InMemoryCardService([
    { grpId: 1, name: 'Lightning Strike', colors: ['R'] },
    { grpId: 2, name: 'Fable of the Mirror-Breaker // Reflection of Kiki-Jiki', colors: ['R'] },
  ]) }
  return render(<ServicesProvider services={services}><p><CardName name={name} /></p></ServicesProvider>)
}

describe('CardName', () => {
  it('leaves names the card list does not know as plain text', () => {
    renderName('Invented Card')
    expect(screen.getByText('Invented Card').tagName).toBe('SPAN')
    expect(screen.queryByRole('button')).toBeNull()
  })

  it('shows the Scryfall image and link after the mouse rests on the name', () => {
    vi.useFakeTimers()
    renderName('Lightning Strike')
    const btn = screen.getByRole('button', { name: 'Lightning Strike' })
    fireEvent.pointerEnter(btn, { pointerType: 'mouse' })
    expect(screen.queryByRole('dialog')).toBeNull()
    act(() => vi.advanceTimersByTime(HOVER_DELAY_MS))
    const dlg = screen.getByRole('dialog', { name: 'Lightning Strike' })
    expect(dlg.querySelector('img')?.getAttribute('src')).toContain('api.scryfall.com/cards/named?exact=Lightning+Strike')
    expect(screen.getByRole('link', { name: /Open on Scryfall/ }).getAttribute('href')).toContain('scryfall.com/search')
    vi.useRealTimers()
  })

  it('opens on click (touch, keyboard) and closes with Escape', async () => {
    renderName('Lightning Strike')
    await userEvent.click(screen.getByRole('button', { name: 'Lightning Strike' }))
    expect(screen.getByRole('dialog')).toBeInTheDocument()
    await userEvent.keyboard('{Escape}')
    // Closed (jsdom never finishes Motion's exit animation, so check the trigger's state).
    expect(screen.getByRole('button', { name: 'Lightning Strike' })).toHaveAttribute('aria-expanded', 'false')
  })

  it('flips a double-faced card found by its front face', async () => {
    renderName('Fable of the Mirror-Breaker')
    await userEvent.click(screen.getByRole('button', { name: 'Fable of the Mirror-Breaker' }))
    await userEvent.click(screen.getByRole('button', { name: 'Flip' }))
    expect(screen.getByRole('dialog').querySelector('img')?.getAttribute('src')).toContain('face=back')
  })
})

describe('placePreview', async () => {
  const { placePreview } = await import('./CardName')
  const box = (left: number, top: number, w: number, h: number) => ({ left, top, right: left + w, bottom: top + h })
  const size = { w: 300, h: 418 } // popover 316 × 482

  it('opens left of the decklist panel, centered on the name', () => {
    const p = placePreview(box(860, 500, 120, 20), box(820, 300, 420, 600), 1280, 1000, size)
    expect(p.left).toBe(820 - 316 - 16)
    expect(p.top).toBe(Math.round(510 - 482 / 2))
  })

  it('stays on screen near the top and bottom', () => {
    expect(placePreview(box(860, 20, 120, 20), box(820, 0, 420, 600), 1280, 1000, size).top).toBe(8)
    expect(placePreview(box(860, 980, 120, 20), box(820, 400, 420, 600), 1280, 1000, size).top).toBe(1000 - 482 - 8)
  })

  it('goes right of the panel when the left has no room, and under the name on phones', () => {
    expect(placePreview(box(60, 500, 120, 20), box(20, 300, 420, 600), 1280, 1000, size).left).toBe(440 + 16)
    expect(placePreview(box(20, 300, 120, 20), box(10, 100, 370, 600), 390, 844, size)).toEqual({ left: 20, top: 328 })
  })
})

it('with an Arena card id, shows that exact Arena printing (Alchemy, Arena-only names)', async () => {
  const { InMemoryCardService } = await import('../core/services/cardService')
  const services = { ...createFakeServices(), cards: new InMemoryCardService([{ grpId: 99, name: 'A-Goldspan Dragon', colors: ['R'] }]) }
  render(<ServicesProvider services={services}><p><CardName name="A-Goldspan Dragon" grpId={99} /></p></ServicesProvider>)
  await userEvent.click(screen.getByRole('button', { name: 'A-Goldspan Dragon' }))
  expect(screen.getByRole('dialog').querySelector('img')?.getAttribute('src')).toBe('https://api.scryfall.com/cards/arena/99?format=image&version=normal')
})

it('falls back to the image by name when Scryfall lacks the Arena id', async () => {
  const { InMemoryCardService } = await import('../core/services/cardService')
  const { fireEvent } = await import('@testing-library/react')
  const services = { ...createFakeServices(), cards: new InMemoryCardService([{ grpId: 7, name: 'Lightning Strike', colors: ['R'] }]) }
  render(<ServicesProvider services={services}><p><CardName name="Lightning Strike" grpId={7} /></p></ServicesProvider>)
  await userEvent.click(screen.getByRole('button', { name: 'Lightning Strike' }))
  const img = () => screen.getByRole('dialog').querySelector('img')!
  expect(img().getAttribute('src')).toContain('/cards/arena/7')
  fireEvent.error(img())
  expect(img().getAttribute('src')).toContain('named?exact=Lightning+Strike')
  fireEvent.error(img())
  expect(screen.getByText('Image unavailable')).toBeInTheDocument()
})
