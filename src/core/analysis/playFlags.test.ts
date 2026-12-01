import { describe, expect, it } from 'vitest'
import type { GameReplay, ReplayTurn } from '../log/gameLog'
import { flagSummary, playFlags } from './playFlags'

const LAND = 1
const BEAR = 2
const BOLT = 3
const STARS = 4
const cards = { isLand: (id: number) => id === LAND, isInstant: (id: number) => id === STARS, name: (id: number) => ({ 1: 'Forest', 2: 'Bear', 3: 'Ogre', 4: 'Consult the Star Charts' })[id] ?? `#${id}` }
const turn = (n: number, mine: boolean, o: Partial<ReplayTurn> = {}): ReplayTurn => ({
  turn: n, mine, life: [20, 20], hand: [], oppHand: 5, library: [40, 40], battlefield: [[], []], graveyard: [[], []], exile: [[], []], events: [], ...o,
})
const replay = (turns: ReplayTurn[], o: Partial<GameReplay> = {}): GameReplay => ({ matchId: 'm', gameNumber: 1, mulligans: 0, oppMulligans: 0, openingHand: [LAND, LAND, LAND, BEAR, BEAR, BOLT, BOLT], openingLands: 3, turns, ...o })

describe('play flags', () => {
  it('flags a land Arena offered that wasn’t played, but not on the last turn', () => {
    const f = playFlags(replay([turn(1, true, { offered: { land: true, castable: [] } }), turn(2, false), turn(3, true, { offered: { land: true, castable: [] } })]), cards)
    expect(f.map((x) => [x.kind, x.turn])).toEqual([['missed-land', 1]])
  })
  it('a land played that turn is fine', () => {
    const f = playFlags(replay([turn(1, true, { offered: { land: true, castable: [] }, events: [{ who: 'me', kind: 'land', grpId: LAND }] }), turn(2, false)]), cards)
    expect(f).toEqual([])
  })
  it('without Arena’s offers, a land left in hand counts', () => {
    expect(playFlags(replay([turn(1, true, { hand: [LAND, BEAR] }), turn(2, false)]), cards).map((x) => x.kind)).toEqual(['missed-land'])
  })
  it('names spells left castable at the end of a turn', () => {
    const f = playFlags(replay([turn(1, true, { offered: { land: false, castable: [BEAR, BOLT, BEAR] } }), turn(2, false)]), cards)
    expect(f[0]).toMatchObject({ kind: 'castable-left', cards: [BEAR, BOLT] })
    expect(f[0].text).toContain('Bear and Ogre castable')
  })
  it('a hold you used on their turn (a Consult the Star Charts in their end step) is not flagged', () => {
    const f = playFlags(replay([turn(1, true, { offered: { land: false, castable: [BEAR, STARS] }, hand: [BEAR, STARS] }), turn(2, false, { events: [{ who: 'me', kind: 'cast', grpId: STARS }] }), turn(3, true)]), cards)
    expect(f).toEqual([])
  })
  it('holding up an affordable instant is the plan for control and midrange; for aggro it is a softer note', () => {
    const r = replay([turn(1, true, { offered: { land: false, castable: [BEAR], instants: [STARS] }, hand: [BEAR, STARS] }), turn(2, false), turn(3, true)])
    expect(playFlags(r, cards, { role: 'control' })).toEqual([])
    expect(playFlags(r, cards, { role: 'midrange' })).toEqual([])
    const f = playFlags(r, cards, { role: 'aggro' })
    expect(f).toMatchObject([{ kind: 'held-up-mana', tone: 'note' }])
    expect(f[0].text).toContain("You didn't cast Bear. Why you might have held it: you held up Consult the Star Charts")
  })
  it('the deck’s role shapes the wording: aggro’s early mana, control’s land drops, Limited keeps', () => {
    const aggro = playFlags(replay([turn(1, true, { offered: { land: false, castable: [BEAR] } }), turn(2, false)]), cards, { role: 'aggro' })
    expect(aggro[0].text).toContain('Aggro decks want every early point of mana spent')
    const control = playFlags(replay([turn(1, true, { offered: { land: true, castable: [] } }), turn(2, false)]), cards, { role: 'control' })
    expect(control[0].text).toContain('Control decks need every land drop')
    const keep = playFlags(replay([turn(1, true)], { openingLands: 1 }), cards, { limited: true })
    expect(keep[0].text).toContain('In Limited a one-land keep is almost never right')
  })
  it('a flash card (The Wandering Emperor) held with mana up is treated like an instant', () => {
    const EMPEROR = 5
    const flashy = { ...cards, isInstant: (id: number) => id === STARS || id === EMPEROR, name: (id: number) => (id === EMPEROR ? 'The Wandering Emperor' : cards.name(id)) }
    // Offered as castable at sorcery speed too: still never "castable but not cast".
    expect(playFlags(replay([turn(1, true, { offered: { land: false, castable: [EMPEROR] } }), turn(2, false)]), flashy)).toEqual([])
    // Held with a creature castable, flashed in on their turn: the plan, nothing flagged.
    expect(playFlags(replay([turn(1, true, { offered: { land: false, castable: [BEAR, EMPEROR] }, hand: [BEAR, EMPEROR] }), turn(2, false, { events: [{ who: 'me', kind: 'cast', grpId: EMPEROR }] }), turn(3, true)]), flashy)).toEqual([])
  })
  it('a flash card held through their attack is worth a look (flash is best during their combat)', () => {
    const EMPEROR = 5
    const flashy = { ...cards, isInstant: (id: number) => id === STARS || id === EMPEROR, hasFlash: (id: number) => id === EMPEROR, name: (id: number) => (id === EMPEROR ? 'The Wandering Emperor' : cards.name(id)) }
    const f = playFlags(replay([turn(1, true, { offered: { land: false, castable: [EMPEROR] }, hand: [EMPEROR] }), turn(2, false, { events: [{ who: 'me', kind: 'damage', amount: 3 }] }), turn(3, true)]), flashy)
    expect(f).toMatchObject([{ kind: 'flash-held', tone: 'check' }])
    expect(f[0].text).toContain('They attacked you and The Wandering Emperor stayed in hand')
    // No attack: holding it was reasonable, nothing to say.
    expect(playFlags(replay([turn(1, true, { offered: { land: false, castable: [EMPEROR] }, hand: [EMPEROR] }), turn(2, false), turn(3, true)]), flashy)).toEqual([])
  })
  it('well ahead on board, holding back is explained as playing around a sweeper (a note, not a check)', () => {
    const bf: ReplayTurn['battlefield'] = [[{ grpId: BEAR, creature: true }, { grpId: BEAR, creature: true }, { grpId: BEAR, creature: true }], []]
    const f = playFlags(replay([turn(1, true, { offered: { land: false, castable: [BOLT] }, battlefield: bf }), turn(2, false), turn(3, true)]), cards)
    expect(f).toMatchObject([{ kind: 'castable-left', tone: 'note' }])
    expect(f[0].text).toContain('plays around a sweeper')
  })
  it('an instant you could not afford is not "holding up mana": the spell left castable is flagged', () => {
    const f = playFlags(replay([turn(1, true, { offered: { land: false, castable: [BEAR], instants: [] }, hand: [BEAR, STARS] }), turn(2, false), turn(3, true)]), cards)
    expect(f.map((x) => x.kind)).toEqual(['castable-left'])
  })
  it('an instant is never "castable but not cast", even if Arena offered it', () => {
    expect(playFlags(replay([turn(1, true, { offered: { land: false, castable: [STARS] } }), turn(2, false)]), cards)).toEqual([])
  })
  it('flags a seven-card keep with one land, not a mulligan', () => {
    expect(playFlags(replay([turn(1, true)], { openingLands: 1 }), cards)[0].kind).toBe('risky-keep')
    expect(playFlags(replay([turn(1, true)], { openingLands: 1, mulligans: 1, openingHand: [1, 2, 2, 2, 2, 2] }), cards)).toEqual([])
  })
  it('notes being stuck on lands and flooding as context', () => {
    const bf = (n: number) => [Array.from({ length: n }, () => ({ grpId: LAND, land: true })), []] as ReplayTurn['battlefield']
    const t = [1, 3, 5, 7, 9, 11].map((n, i) => turn(n, true, { battlefield: bf(i === 3 ? 2 : 7), hand: i === 5 ? [LAND, LAND] : [BEAR], events: [{ who: 'me', kind: 'land', grpId: LAND }] }))
    const f = playFlags(replay([...t, turn(12, false)]), cards)
    expect(f.filter((x) => x.tone === 'note').map((x) => x.kind)).toEqual(['stuck-on-lands', 'flooded'])
    expect(flagSummary(f)).toBeNull()
  })
  it('sums up the ones worth a look', () => {
    const f = playFlags(replay([turn(1, true, { offered: { land: true, castable: [BEAR] } }), turn(2, false)]), cards)
    expect(flagSummary(f)).toBe('Worth a look: 1 missed land drop and 1 turn ended with spells castable.')
  })
})
