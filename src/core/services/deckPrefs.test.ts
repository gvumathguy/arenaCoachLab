import { describe, expect, it } from 'vitest'
import { DECK_PREFS_KEY, LocalDeckPrefsStore, MemoryDeckPrefsStore, SwitchableDeckPrefsStore } from './deckPrefs'

const storage = () => {
  const m = new Map<string, string>()
  return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v) }
}

describe('deck prefs', () => {
  it('keeps and un-keeps a card per deck, and tells listeners', () => {
    const s = new MemoryDeckPrefsStore()
    let calls = 0
    s.subscribe(() => calls++)
    s.setKeep('a', 'Ogre', true)
    s.setKeep('a', 'Bolt', true)
    expect(s.get('a').keep).toEqual(['Bolt', 'Ogre'])
    expect(s.get('b').keep).toEqual([])
    s.setKeep('a', 'Ogre', false)
    expect(s.get('a').keep).toEqual(['Bolt'])
    expect(calls).toBe(3)
  })

  it('returns the same object until that deck changes (safe for useSyncExternalStore)', () => {
    const s = new MemoryDeckPrefsStore()
    expect(s.get('a')).toBe(s.get('a'))
    s.setDismissed('a', ['x|y'])
    const one = s.get('a')
    s.setKeep('b', 'Ogre', true)
    expect(s.get('a')).toBe(one)
  })

  it('the saved store survives a reload, reads nothing from broken data, and clears', () => {
    const st = storage()
    const s = new LocalDeckPrefsStore(st)
    s.setKeep('a', 'Ogre', true)
    s.setDismissed('a', ['ogre|raider', 'ogre|raider'])
    expect(new LocalDeckPrefsStore(st).get('a')).toEqual({ keep: ['Ogre'], dismissed: ['ogre|raider'] })
    s.clear()
    expect(new LocalDeckPrefsStore(st).get('a').keep).toEqual([])
    st.setItem(DECK_PREFS_KEY, '{"a":{"keep":"nope"},"b":7}')
    expect(new LocalDeckPrefsStore(st).get('a')).toEqual({ keep: [], dismissed: [] })
  })

  it('demo choices never reach the player’s saved ones', () => {
    let demo = true
    const player = new LocalDeckPrefsStore(storage())
    const s = new SwitchableDeckPrefsStore(() => demo, new MemoryDeckPrefsStore(), player)
    s.setKeep('a', 'Demo Card', true)
    expect(player.get('a').keep).toEqual([])
    demo = false
    expect(s.get('a').keep).toEqual([])
    s.setKeep('a', 'Ogre', true)
    expect(player.get('a').keep).toEqual(['Ogre'])
  })

  it('forgets the choices of decks that no longer exist, and tells listeners only when something went', () => {
    const st = storage()
    const s = new LocalDeckPrefsStore(st)
    s.setKeep('here', 'Ogre', true)
    s.setKeep('gone', 'Bolt', true)
    let calls = 0
    s.subscribe(() => calls++)
    s.prune(['here', 'other'])
    expect(s.get('gone').keep).toEqual([])
    expect(s.get('here').keep).toEqual(['Ogre'])
    expect(Object.keys(JSON.parse(st.getItem(DECK_PREFS_KEY)!))).toEqual(['here'])
    expect(calls).toBe(1)
    s.prune(['here'])
    expect(calls).toBe(1)
  })
})
