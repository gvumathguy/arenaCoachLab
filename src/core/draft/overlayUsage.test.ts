import { expect, it } from 'vitest'
import { OverlayTally, overlayUsage, type OverlayDraftSummary } from './overlayUsage'
import { LocalOverlayUsageStore, MemoryOverlayUsageStore, OVERLAY_USAGE_KEY } from '../services/overlayUsageStore'

const state = (o: { event?: string; picked?: number[]; pack?: number[]; packNumber?: number; pickNumber?: number }) => ({ event: 'PremierDraft_TST_1', setCode: 'TST', picked: [], pack: [], packNumber: 1, pickNumber: 1, ...o })

it('counts the packs shown, the picks made while one showed, and how often the pick was the top or a strong one', () => {
  const t = new OverlayTally()
  const ranked = [{ grpId: 1, tier: 'top' as const }, { grpId: 2, tier: 'strong' as const }, { grpId: 3, tier: 'weak' as const }]
  t.observe(state({ pack: [1, 2, 3] }), ranked)
  t.observe(state({ pack: [1, 2, 3] }), ranked) // the same pack again: counted once
  t.observe(state({ picked: [1] }), [])
  t.observe(state({ picked: [1], pack: [2, 3], pickNumber: 2 }), ranked.slice(1))
  t.observe(state({ picked: [1, 2] }), [])
  t.observe(state({ picked: [1, 2], pack: [3], pickNumber: 3 }), ranked.slice(2))
  t.observe(state({ picked: [1, 2, 3] }), [])
  // A pick made with no pack on screen (the overlay missed it) isn't counted.
  t.observe(state({ picked: [1, 2, 3, 9] }), [])
  expect(t).toMatchObject({ packs: 3, picks: 3, top: 1, strong: 1 })
  expect(t.summary({ id: 'k', opens: 2, at: new Date('2026-12-02T10:00:00Z'), deck: ['A'], deckColors: 'WU' })).toEqual({ v: 1, id: 'k', event: 'PremierDraft_TST_1', set: 'TST', opens: 2, packs: 3, picks: 3, top: 1, strong: 1, completedAt: '2026-12-02T10:00:00.000Z', deck: ['A'], deckColors: 'WU' })
  // Another draft starts over.
  t.observe(state({ event: 'QuickDraft_TST_2', pack: [5] }), [{ grpId: 5, tier: 'top' }])
  expect(t).toMatchObject({ packs: 1, picks: 0, event: 'QuickDraft_TST_2' })
})

const draft = (o: Partial<OverlayDraftSummary>): OverlayDraftSummary => ({ v: 1, id: 'd', event: 'PremierDraft_TST_1', set: 'TST', opens: 1, packs: 42, picks: 40, top: 20, strong: 10, completedAt: '2026-11-20T10:00:00.000Z', ...o })
const run = (id: string, setName: string, startedAt: string, wins: number, losses: number, kind = 'Premier Draft') => ({ id, setName, kind, startedAt, wins, losses, bo: 'Bo1' as const })

it('adds the drafts up and splits your draft runs into overlay-assisted ones and the rest', () => {
  const drafts = [draft({ id: 'a' }), draft({ id: 'b', set: 'FRA', event: 'QuickDraft_FRA_1', picks: 10, top: 2, strong: 3, opens: 3, completedAt: '2026-11-25T10:00:00.000Z' })]
  const runs = [
    run('before', 'TST', '2026-11-10T10:00:00.000Z', 2, 3),
    run('after', 'TST', '2026-11-20T10:30:00.000Z', 7, 1),
    run('later', 'TST', '2026-11-22T10:30:00.000Z', 1, 3),
    run('sealed', 'TST', '2026-11-21T10:30:00.000Z', 5, 3, 'Sealed'),
  ]
  const u = overlayUsage(drafts, runs, { pendingOpens: 2 })
  expect(u).toMatchObject({ opens: 6, packs: 84, picks: 50, top: 22, strong: 13, lastUsed: '2026-11-25T10:00:00.000Z', bySet: [['TST', 1], ['FRA', 1]] })
  expect(u.topRate).toBeCloseTo(0.44, 5)
  expect(u.strongRate).toBeCloseTo(0.7, 5)
  expect(u.assisted).toMatchObject({ runs: 1, wins: 7, losses: 1, trophies: 1, avgWins: 7 })
  expect(u.unassisted).toMatchObject({ runs: 2, wins: 3, losses: 6, trophies: 0 })
  expect(u.unassisted.winRate).toBeCloseTo(1 / 3, 5)
  // A period: only what falls in it.
  const recent = overlayUsage(drafts, runs, { from: new Date('2026-11-24T00:00:00.000Z') })
  expect(recent).toMatchObject({ opens: 3, picks: 10 })
  expect(recent.assisted.runs + recent.unassisted.runs).toBe(0)
  expect(overlayUsage([], []).topRate).toBeNull()
})

it('the store counts opens until a draft is saved, keeps one summary per draft, and survives a reload', () => {
  const mem = new Map<string, string>()
  const storage = { getItem: (k: string) => mem.get(k) ?? null, setItem: (k: string, v: string) => void mem.set(k, v) }
  const store = new LocalOverlayUsageStore(storage)
  let seen = 0
  store.subscribe(() => seen++)
  store.opened()
  store.opened()
  expect(store.pendingOpens()).toBe(2)
  store.save(draft({ id: 'a', opens: store.pendingOpens() }))
  expect(store.pendingOpens()).toBe(0)
  store.save(draft({ id: 'a', opens: 2, picks: 41 })) // the same draft again replaces it
  expect(store.drafts()).toHaveLength(1)
  expect(store.drafts()[0].picks).toBe(41)
  expect(store.has('a')).toBe(true)
  expect(seen).toBe(4)
  const again = new LocalOverlayUsageStore(storage)
  expect(again.drafts()).toHaveLength(1)
  expect(JSON.parse(mem.get(OVERLAY_USAGE_KEY)!)).toMatchObject({ v: 1, opens: 0 })
  // Unreadable storage starts empty and never throws.
  mem.set(OVERLAY_USAGE_KEY, '{bad')
  expect(new LocalOverlayUsageStore(storage).drafts()).toEqual([])
  expect(new MemoryOverlayUsageStore().drafts()).toEqual([])
})
