import { describe, expect, it } from 'vitest'
import { CoachUsage, coachAllowance, periodKey, safetyCheck, sanitize } from './coachQuota'
import { cardsInQuestion } from './services/coachService'

const plan = (o: Partial<{ coach: boolean; trial: boolean; products: string[]; signedIn: boolean }>) => ({
  has: () => !!o.coach,
  trialActive: () => !!o.trial,
  state: () => ({ products: o.products ?? [] }),
  offersPurchases: () => o.signedIn ?? true,
})

describe('coach allowance', () => {
  it('follows the plan', () => {
    expect(coachAllowance(plan({}))).toMatchObject({ limit: 5, period: 'week' })
    expect(coachAllowance(plan({ trial: true }))).toMatchObject({ limit: 20, period: 'day' })
    expect(coachAllowance(plan({ coach: true }))).toMatchObject({ limit: 20, period: 'week' })
    expect(coachAllowance(plan({ coach: true, products: ['mtgac_all_yearly'] }))).toMatchObject({ limit: 50 })
  })
  it('counts per UTC day or ISO week, with refunds', () => {
    expect(periodKey('week', Date.parse('2026-12-01T00:00:00Z'))).toBe('2026-W49')
    expect(periodKey('week', Date.parse('2027-01-01T12:00:00Z'))).toBe('2026-W53')
    expect(periodKey('day', Date.parse('2026-12-01T23:59:00Z'))).toBe('2026-12-01')
    let now = Date.parse('2026-12-01T10:00:00Z')
    const u = new CoachUsage(() => now)
    u.add('a', 'day')
    u.add('a', 'day')
    u.refund('a', 'day')
    expect(u.used('a', 'day')).toBe(1)
    now += 86_400_000
    expect(u.used('a', 'day')).toBe(0)
  })
})

it('refuses abuse and strips control characters', () => {
  expect(safetyCheck('how do I mulligan')).toBe('ok')
  expect(safetyCheck('kys')).toBe('refused')
  expect(sanitize('a\u0000b\u0007c', 2)).toBe('ab')
})

it('finds the cards a question names', () => {
  const deck = [
    { name: 'Lightning Strike', count: 4, colors: [], type: 'spell' as const },
    { name: 'Mountain', count: 20, colors: [], type: 'land' as const },
  ]
  expect(cardsInQuestion('Is lightning strike good here? What about [[Shock]] and "Play with Fire"?', deck)).toEqual(['Shock', 'Play with Fire', 'Lightning Strike'])
  expect(cardsInQuestion('more mountain?', deck)).toEqual([])
})

it('sanitize also strips text-direction marks and zero-width characters, so text can’t reorder or hide', () => {
  expect(sanitize('Ro‮ok⁦wa⁩ter')).toBe('Rookwater')
  expect(sanitize('a‎b‏c‪d‬e')).toBe('abcde')
  expect(sanitize('z​e‌r‍o⁠w﻿!')).toBe('ze\u200cr\u200dow!')
  // The joiners (U+200C, U+200D) stay: family and flag emoji and Arabic, Persian and Indic text need them.
  expect(sanitize('👨‍👩‍👧')).toBe('👨‍👩‍👧')
  expect(sanitize('line\none\ttab')).toBe('line\none\ttab')
})
