import { describe, expect, it } from 'vitest'
import { LocalDraftMarksStore, MemoryDraftMarksStore, SwitchableDraftMarksStore, DRAFT_MARKS_KEY, MAX_DRAFTS } from './draftMarks'

/** A Storage stand-in. */
function storage(init: Record<string, string> = {}) {
  const m = new Map(Object.entries(init))
  return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v), raw: m }
}
const throwing = { getItem: () => { throw new Error('denied') }, setItem: () => { throw new Error('denied') } }

describe('draft marks', () => {
  it('sets, reads and clears a mark (back to the default deletes it)', () => {
    let t = 1
    const s = new MemoryDraftMarksStore(() => t++)
    expect(s.get('E#1')).toBeUndefined()
    s.setMark('E#1', 3, 99, 'aside')
    expect(s.get('E#1')?.marks[3]).toEqual({ grpId: 99, mark: 'aside' })
    s.setMark('E#1', 3, 99, null)
    expect(s.get('E#1')?.marks[3]).toBeUndefined()
  })
  it('keeps the pack size seen at pick 1, and tells subscribers', () => {
    const s = new MemoryDraftMarksStore()
    let n = 0
    s.subscribe(() => n++)
    s.setPackSize('E#1', 15)
    expect(s.get('E#1')?.packSize).toBe(15)
    s.setPackSize('E#1', 15) // same: no change
    expect(n).toBe(1)
  })
  it(`keeps only the ${MAX_DRAFTS} most recent drafts`, () => {
    let t = 0
    const st = storage()
    const s = new LocalDraftMarksStore(st, () => ++t)
    for (let i = 0; i < 12; i++) s.setMark(`E#${i}`, 0, i, 'aside')
    const saved = JSON.parse(st.raw.get(DRAFT_MARKS_KEY)!)
    expect(Object.keys(saved)).toHaveLength(MAX_DRAFTS)
    expect(saved['E#0']).toBeUndefined()
    expect(saved['E#11'].marks['0']).toEqual({ grpId: 11, mark: 'aside' })
    // A new store reads what was saved.
    expect(new LocalDraftMarksStore(st).get('E#11')?.v).toBe(1)
  })
  it('works for the session when storage throws or holds junk', () => {
    const s = new LocalDraftMarksStore(throwing)
    expect(() => s.setMark('E#1', 0, 1, 'aside')).not.toThrow()
    expect(s.get('E#1')?.marks[0]?.mark).toBe('aside')
    expect(new LocalDraftMarksStore(storage({ [DRAFT_MARKS_KEY]: '{not json' })).get('E#1')).toBeUndefined()
  })
  it('uses the memory store for demo data so it never mixes with the player’s marks', () => {
    let demo = true
    const local = new MemoryDraftMarksStore()
    const memory = new MemoryDraftMarksStore()
    const s = new SwitchableDraftMarksStore(() => demo, memory, local)
    s.setMark('E#1', 0, 1, 'aside')
    expect(memory.get('E#1')).toBeDefined()
    expect(local.get('E#1')).toBeUndefined()
    demo = false
    expect(s.get('E#1')).toBeUndefined()
  })
})
