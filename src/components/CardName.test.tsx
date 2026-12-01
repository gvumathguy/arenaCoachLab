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
