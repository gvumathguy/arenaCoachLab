import { readFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { describe, expect, it } from 'vitest'
import { faviconSvg, markInner, markSvg } from './brandMark'

const ROOT = resolve(import.meta.dirname, '../../..')
const WUBRG = ['#F4ECD0', '#4B9FE0', '#8A7B8E', '#B3261E', '#3FA862']
const svg = (markup: string) => new DOMParser().parseFromString(markup, 'image/svg+xml').documentElement

describe('the Arena Coach mark (C3: card back, fanned pair)', () => {
  it('is a brass-rimmed card back with a steel card fanned behind it, and no trend arrow', () => {
    const doc = svg(markSvg({ drawing: 'full' }))
    expect(doc.getAttribute('viewBox')).toBe('0 0 64 64')
    expect(doc.querySelector('[transform="rotate(14) translate(-15 -42)"]')).not.toBeNull()
    expect(doc.querySelector('[transform="rotate(-6) translate(-15 -42)"] [stroke="#d4b06a"]')).not.toBeNull()
    expect(doc.querySelector('polyline, polygon')).toBeNull()
    for (const colour of WUBRG) expect(doc.querySelector(`[fill="${colour}"]`), colour).not.toBeNull()
  })

  it('has three bars in the full drawing and two thick bars in the 16px drawing', () => {
    const bars = (drawing: 'full' | 'small') => svg(markSvg({ drawing })).querySelectorAll('[fill="#7b98b6"]').length
    expect(bars('full')).toBe(3)
    expect(bars('small')).toBe(2)
  })

  it('draws the maskable icon full bleed, smaller, so it sits inside the safe circle', () => {
    const doc = svg(markSvg({ drawing: 'full', tile: 'square', scale: 0.74 }))
    expect(doc.querySelector('rect')?.getAttribute('rx')).toBeNull()
    expect(markSvg({ drawing: 'full', tile: 'square', scale: 0.74 })).toContain('scale(0.74)')
  })

  it('public/favicon.svg is the generated favicon, switching to the 16px drawing at tab size', () => {
    const file = readFileSync(join(ROOT, 'public/favicon.svg'), 'utf8')
    expect(file).toBe(faviconSvg())
    const doc = svg(file)
    expect(doc.querySelector('g.full')).not.toBeNull()
    expect(doc.querySelector('g.small')).not.toBeNull()
    expect(doc.querySelector('style')?.textContent).toContain('max-width')
  })

  it('the inline mark is the tile and full drawing, and escapes a title', () => {
    expect(markInner('full')).toContain('rotate(-6)')
    expect(markInner('full', 'A <b> & c')).toContain('<title>A &lt;b&gt; &amp; c</title>')
  })
})
