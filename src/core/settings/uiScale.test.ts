import { describe, expect, it } from 'vitest'
import { DISPLAY_SIZES, autoScale, effectiveScale, parseDisplaySize, toLayout, unscaleBox } from './uiScale'

describe('display size', () => {
  it("offers Auto and the live app's fixed sizes", () => {
    expect(DISPLAY_SIZES.map((d) => d.label)).toEqual(['Auto', '90%', '100%', '115%', '130%', '150%'])
  })

  it('reads a saved choice, falling back to Auto', () => {
    expect(parseDisplaySize('p130')).toBe('p130')
    expect(parseDisplaySize('huge')).toBe('auto')
    expect(parseDisplaySize(undefined)).toBe('auto')
  })

  it('Auto leaves phones and laptops alone and grows on big monitors', () => {
    expect(autoScale(390, 800)).toBe(1)
    expect(autoScale(1600, 1000)).toBe(1)
    expect(autoScale(1920, 1080)).toBeCloseTo(1.15)
    expect(autoScale(2240, 1400)).toBeCloseTo(1.25)
    expect(autoScale(2560, 1440)).toBeCloseTo(1.35)
    expect(autoScale(3440, 1440)).toBeCloseTo(1.6)
    expect(autoScale(5000, 2000)).toBeCloseTo(1.6)
  })

  it('Auto keeps at least 640 rows in a short window', () => {
    expect(autoScale(3440, 800)).toBeCloseTo(1.25)
    expect(autoScale(3440, 500)).toBe(1)
  })

  it('a fixed size applies as chosen when the window has room', () => {
    expect(effectiveScale(1920, 1080, 'p90')).toBe(0.9)
    expect(effectiveScale(1920, 1080, 'p100')).toBe(1)
    expect(effectiveScale(1920, 1080, 'p150')).toBe(1.5)
    expect(effectiveScale(1920, 1080, 'auto')).toBeCloseTo(1.15)
  })

  it('never enlarges a phone below 360 px of layout', () => {
    expect(effectiveScale(360, 800, 'p150')).toBe(1)
    expect(effectiveScale(414, 800, 'p150')).toBeCloseTo(1.15)
  })

  it('never shrinks a phone: 90% would make touch targets too small', () => {
    expect(effectiveScale(360, 800, 'p90')).toBe(1)
    expect(effectiveScale(599, 800, 'p90')).toBe(1)
    expect(effectiveScale(600, 800, 'p90')).toBe(0.9)
  })

  it("never enlarges a desktop window below the desktop layout's 900 px", () => {
    // CSS breakpoints follow the real window, so a scaled desktop layout must keep its minimum width.
    expect(effectiveScale(1280, 800, 'p150')).toBeCloseTo(1280 / 900)
    expect(effectiveScale(1280, 800, 'p130')).toBe(1.3)
    expect(effectiveScale(900, 800, 'p150')).toBe(1)
  })
})

// A zoomed page reports the pointer and getBoundingClientRect in screen px, while the page lays out
// (SVG coordinates, left/top, scroll offsets) in its own px.
describe('pointer positions on a zoomed page', () => {
  it('turns a pointer position into the element\'s own coordinates from its drawn and laid-out width', () => {
    expect(toLayout(400, 100, 900, 600)).toBe(200)
    expect(toLayout(400, 100, 600, 600)).toBe(300)
    expect(toLayout(130, 100, 0, 600)).toBe(30)
  })

  it('turns a drawn box into layout px', () => {
    expect(unscaleBox({ left: 150, top: 300, right: 450, bottom: 330 }, 1.5)).toEqual({ left: 100, top: 200, right: 300, bottom: 220 })
    const box = { left: 1, top: 2, right: 3, bottom: 4 }
    expect(unscaleBox(box, 1)).toEqual(box)
  })
})
