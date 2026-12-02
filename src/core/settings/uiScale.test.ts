import { describe, expect, it } from 'vitest'
import { DISPLAY_SIZES, autoScale, effectiveScale, parseDisplaySize } from './uiScale'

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
    expect(effectiveScale(360, 800, 'p90')).toBe(0.9)
  })

  it("never enlarges a desktop window below the desktop layout's 900 px", () => {
    // CSS breakpoints follow the real window, so a scaled desktop layout must keep its minimum width.
    expect(effectiveScale(1280, 800, 'p150')).toBeCloseTo(1280 / 900)
    expect(effectiveScale(1280, 800, 'p130')).toBe(1.3)
    expect(effectiveScale(900, 800, 'p150')).toBe(1)
  })
})
