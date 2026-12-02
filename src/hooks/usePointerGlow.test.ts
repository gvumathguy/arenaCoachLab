import { afterEach, expect, it, vi } from 'vitest'
import { attachPointerGlow } from './usePointerGlow'

afterEach(() => {
  document.body.innerHTML = ''
  vi.restoreAllMocks()
})

function move(target: Element, x: number, y: number, pointerType = 'mouse') {
  const e = new MouseEvent('pointermove', { bubbles: true, clientX: x, clientY: y }) as MouseEvent & { pointerType: string }
  Object.defineProperty(e, 'pointerType', { value: pointerType })
  target.dispatchEvent(e)
}

it('puts the glow where the mouse is on the card under it, once per frame', () => {
  vi.spyOn(window, 'requestAnimationFrame').mockImplementation((cb) => { cb(0); return 1 })
  document.body.innerHTML = '<div class="panel-card"><p id="inner">x</p></div><div id="out"></div>'
  const card = document.querySelector('.panel-card') as HTMLElement
  vi.spyOn(card, 'getBoundingClientRect').mockReturnValue({ left: 100, top: 50 } as DOMRect)
  const off = attachPointerGlow(document)
  move(document.getElementById('inner')!, 130, 90)
  expect(card.classList.contains('has-glow')).toBe(true)
  expect(card.style.getPropertyValue('--gx')).toBe('30px')
  expect(card.style.getPropertyValue('--gy')).toBe('40px')
  off()
  move(document.getElementById('inner')!, 200, 200)
  expect(card.style.getPropertyValue('--gx')).toBe('30px')
})

it('ignores touch and pen, and places outside cards', () => {
  vi.spyOn(window, 'requestAnimationFrame').mockImplementation((cb) => { cb(0); return 1 })
  document.body.innerHTML = '<div class="panel-card"></div><div id="out"></div>'
  const card = document.querySelector('.panel-card') as HTMLElement
  const off = attachPointerGlow(document)
  move(card, 10, 10, 'touch')
  move(document.getElementById('out')!, 10, 10)
  expect(card.classList.contains('has-glow')).toBe(false)
  off()
})

it('puts the glow under the mouse when Display size has the page zoomed', () => {
  vi.spyOn(window, 'requestAnimationFrame').mockImplementation((cb) => { cb(0); return 1 })
  document.documentElement.style.setProperty('--ui-scale', '1.5')
  document.body.innerHTML = '<div class="panel-card"><p id="inner">x</p></div>'
  const card = document.querySelector('.panel-card') as HTMLElement
  vi.spyOn(card, 'getBoundingClientRect').mockReturnValue({ left: 150, top: 75 } as DOMRect)
  const off = attachPointerGlow(document)
  move(document.getElementById('inner')!, 195, 135)
  document.documentElement.style.removeProperty('--ui-scale')
  off()
  expect(card.style.getPropertyValue('--gx')).toBe('30px')
  expect(card.style.getPropertyValue('--gy')).toBe('40px')
})
