import { describe, expect, it } from 'vitest'
import { boFromWinCondition, brawlVariantOf, classifyEvent, formatFromDeckFormat, namedConstructedFormat } from './eventFormat'

describe('boFromWinCondition', () => {
  const cases: [string | undefined, 'Bo1' | 'Bo3' | undefined][] = [
    ['MatchWinCondition_Best2of3', 'Bo3'],
    ['matchwincondition_best2of3', 'Bo3'],
    ['MatchWinCondition_SingleElimination', 'Bo1'],
    ['MatchWinCondition_Best1of1', 'Bo1'],
    ['MatchWinCondition_Best3of5', undefined],
    ['MatchWinCondition_Something', undefined],
    ['', undefined],
    [undefined, undefined],
  ]
  for (const [input, bo] of cases) it(`${input ?? 'missing'} → ${bo ?? 'unknown'}`, () => expect(boFromWinCondition(input)).toBe(bo))
})

describe('Timeless and the other constructed formats', () => {
  it('a Timeless queue is Timeless, not Historic', () => {
    expect(classifyEvent('Timeless_Ladder')).toMatchObject({ format: 'Timeless', bo: 'Bo1', ranked: true, displayName: 'Ranked Timeless' })
    expect(classifyEvent('Traditional_Timeless_Play')).toMatchObject({ format: 'Timeless', bo: 'Bo3', displayName: 'Timeless · Bo3' })
  })
  it('Alchemy, Pauper, Gladiator and the like go under Other, as the live app groups them', () => {
    expect(classifyEvent('Alchemy_Ladder')).toMatchObject({ format: 'Other', displayName: 'Ranked Alchemy' })
    expect(classifyEvent('Historic_Pauper_Event_20260101').format).toBe('Other')
    expect(classifyEvent('Gladiator_Play').format).toBe('Other')
    // Never a raw id.
    expect(classifyEvent('Historic_Pauper_Event_20260101').displayName).toBe('Historic Pauper Event')
  })
  it('Standard, Historic and Pioneer queues stay where they were', () => {
    expect(classifyEvent('Ladder', { deckFormat: 'Standard' }).format).toBe('Standard')
    expect(classifyEvent('Historic_Ladder').format).toBe('Historic')
    expect(classifyEvent('Explorer_Ladder').format).toBe('Pioneer')
  })
  it('a generic queue takes the deck’s format, Timeless and Alchemy included', () => {
    expect(classifyEvent('Play', { deckFormat: 'Timeless' }).format).toBe('Timeless')
    expect(classifyEvent('DirectGame', { deckFormat: 'TraditionalTimeless' }).format).toBe('Timeless')
    expect(classifyEvent('Play', { deckFormat: 'Alchemy' }).format).toBe('Other')
  })
  it('reads Arena’s deck Format attribute', () => {
    expect(formatFromDeckFormat('Timeless')).toBe('Timeless')
    expect(formatFromDeckFormat('TraditionalTimeless')).toBe('Timeless')
    expect(formatFromDeckFormat('Alchemy')).toBe('Other')
    expect(formatFromDeckFormat('HistoricPauper')).toBe('Other')
    expect(formatFromDeckFormat('Other')).toBe('Other')
    expect(formatFromDeckFormat('Historic')).toBe('Historic')
    expect(formatFromDeckFormat('Explorer')).toBe('Pioneer')
    expect(formatFromDeckFormat('HistoricBrawl')).toBe('Brawl')
  })
  it('names the format an event id spells out, for games saved before Timeless and Other existed', () => {
    expect(namedConstructedFormat('Timeless_Ladder')).toBe('Timeless')
    expect(namedConstructedFormat('Alchemy_Play')).toBe('Other')
    expect(namedConstructedFormat('Historic_Ladder')).toBe('Historic')
    expect(namedConstructedFormat('Ladder')).toBeNull()
    expect(namedConstructedFormat('Play_Brawl_Historic')).toBeNull()
    expect(namedConstructedFormat('PremierDraft_DSK_20240924')).toBeNull()
    expect(namedConstructedFormat(undefined)).toBeNull()
  })
})

describe('Limited events', () => {
  it('give the event kind and the set apart', () => {
    expect(classifyEvent('PremierDraft_DSK_20240924')).toMatchObject({ format: 'Limited', limitedKind: 'Premier Draft', setCode: 'DSK' })
    expect(classifyEvent('TradSealed_FDN_20241112')).toMatchObject({ limitedKind: 'Traditional Sealed', setCode: 'FDN', bo: 'Bo3' })
    expect(classifyEvent('Ladder').limitedKind).toBeUndefined()
  })
})

describe('Brawl variants', () => {
  it('names the variant from the queue, as the live app does', () => {
    expect(brawlVariantOf('Play_Brawl')).toBe('Standard Brawl')
    expect(brawlVariantOf('Play_Brawl_Historic')).toBe('Historic Brawl')
    expect(brawlVariantOf('Brawl_Ladder')).toBe('Competitive Brawl')
    expect(brawlVariantOf('DirectGameBrawl')).toBe('Historic Brawl')
    expect(brawlVariantOf('STXBrawl_Event')).toBe('Standard Brawl')
  })
  it('the deck’s Arena format decides in a queue that doesn’t say', () => {
    expect(brawlVariantOf('Play_Brawl', { deckFormat: 'HistoricBrawl' })).toBe('Historic Brawl')
    expect(brawlVariantOf('Play_Brawl_Historic', { deckFormat: 'HistoricBrawlRanked' })).toBe('Competitive Brawl')
    expect(brawlVariantOf(undefined, { deckFormat: 'StandardBrawl' })).toBe('Standard Brawl')
  })
  it('a 100-card list is never Standard Brawl', () => {
    expect(brawlVariantOf('Play_Brawl', { deckSize: 100 })).toBe('Historic Brawl')
    expect(brawlVariantOf('Play_Brawl', { deckSize: 60 })).toBe('Standard Brawl')
    expect(brawlVariantOf(undefined, { deckSize: 100 })).toBe('Historic Brawl')
  })
  it('reads the old app’s format labels', () => {
    expect(brawlVariantOf(undefined, { deckFormat: 'Competitive Brawl' })).toBe('Competitive Brawl')
    expect(brawlVariantOf(undefined, { deckFormat: 'Historic Brawl' })).toBe('Historic Brawl')
    expect(brawlVariantOf(undefined, { deckFormat: 'Standard Brawl' })).toBe('Standard Brawl')
  })
})
