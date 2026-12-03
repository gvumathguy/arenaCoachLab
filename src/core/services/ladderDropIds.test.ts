import { describe, expect, it } from 'vitest'
import { InMemoryLadderService, LADDERS_KEY } from './ladderService'
import { FIXTURE_LADDERS } from '../fixtures'

function store() {
  const m = new Map<string, string>()
  return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v), removeItem: (k: string) => void m.delete(k) }
}

describe('production ladders: no made-up ones', () => {
  it('starts empty with no fixtures', () => {
    const s = new InMemoryLadderService([], { store: store(), dropIds: FIXTURE_LADDERS.map((l) => l.id) })
    expect(s.list()).toEqual([])
  })
  it("drops made-up ladders saved earlier but keeps the player's own", () => {
    const st = store()
    const own = structuredClone(FIXTURE_LADDERS[0]); own.id = 'mine-1'
    st.setItem(LADDERS_KEY, JSON.stringify({ v: 1, seq: 0, ladders: [...FIXTURE_LADDERS, own] }))
    const s = new InMemoryLadderService([], { store: st, dropIds: FIXTURE_LADDERS.map((l) => l.id) })
    expect(s.list().map((l) => l.id)).toEqual(['mine-1'])
  })
})
