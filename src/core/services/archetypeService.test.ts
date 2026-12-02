import { describe, expect, it, vi } from 'vitest'
import { BundledArchetypeService, InMemoryArchetypeService } from './archetypeService'
import type { ArchetypeIndex } from '../analysis/archetypes'

const DATA: ArchetypeIndex = { source: 'MTGTop8', url: 'https://mtgtop8.com/index', builtAt: '2026-12-02', formats: { Pioneer: [{ name: 'Lotus Field', colors: ['G'], style: 'Combo', cards: ['Lotus Field', 'Hidden Strings'] }] } }

describe('BundledArchetypeService', () => {
  it('loads the list once and tells subscribers', async () => {
    const fetch = vi.fn(async () => ({ ok: true, json: async () => DATA }))
    const s = new BundledArchetypeService({ fetch })
    const seen = vi.fn()
    s.subscribe(seen)
    expect(s.get()).toBeUndefined()
    await Promise.all([s.load(), s.load()])
    expect(s.get()?.formats.Pioneer?.[0].name).toBe('Lotus Field')
    expect(s.version()).toBe(1)
    expect(seen).toHaveBeenCalledTimes(1)
    expect(fetch).toHaveBeenCalledTimes(1)
  })

  it('stays empty when the file is missing or broken', async () => {
    const s = new BundledArchetypeService({ fetch: async () => ({ ok: false, json: async () => ({}) }) })
    expect(await s.load()).toBeUndefined()
    const t = new BundledArchetypeService({ fetch: async () => { throw new Error('offline') } })
    expect(await t.load()).toBeUndefined()
  })
})

it('the in-memory fake hands back what it was given', async () => {
  expect(await new InMemoryArchetypeService(DATA).load()).toBe(DATA)
  expect(new InMemoryArchetypeService().get()).toBeUndefined()
})
