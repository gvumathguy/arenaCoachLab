import { expect, it } from 'vitest'
import { TAG, basicFacts, estimateScore, factsFromRow, has, isBomb, lookupFacts, tagBits, themesOf, toRow, payoffTypes, scryfallRow } from './cardFacts'

const card = (o: Partial<{ type: string; typeLine: string; manaValue: number; colors: string[] }> = {}) => ({ type: 'creature', typeLine: 'Creature — Bear', manaValue: 2, colors: ['G'], ...o })

it('reads the Limited tags from rules text (the live app\'s wording rules)', () => {
  expect(tagBits('Destroy target creature.') & TAG.removal).toBeTruthy()
  expect(tagBits('Exile target card from a graveyard.') & TAG.removal).toBeFalsy()
  expect(tagBits('Shock deals 2 damage to any target.') & TAG.removal).toBeTruthy()
  expect(tagBits('Flying\nWhen this enters, draw a card.')).toBe(TAG.evasion | TAG.cardAdvantage | TAG.flying | TAG.text)
  expect(tagBits('Target creature gets +3/+3 until end of turn.') & TAG.combatTrick).toBeTruthy()
  expect(tagBits('Counter target spell.') & TAG.counter).toBeTruthy()
  expect(tagBits('Put a +1/+1 counter on target creature.') & TAG.counters).toBeTruthy()
  expect(tagBits('')).toBe(0)
})

it('names the themes a card plays into', () => {
  expect(themesOf(factsFromRow([0, tagBits('Create two 1/1 Soldier creature tokens. You gain 2 life.')]))).toEqual(['go-wide tokens', 'lifegain'])
  expect(themesOf(basicFacts())).toEqual([])
})

it('finds the creature types a card rewards', () => {
  expect(payoffTypes('Other Knights you control get +1/+1.')).toEqual(['Knight'])
  expect(payoffTypes('Whenever you cast a Goblin spell, create a 1/1 red Goblin creature token.')).toEqual(['Goblin'])
  expect(payoffTypes('Destroy another target creature.')).toEqual([])
})

it('packs facts into a short row and back', () => {
  const row = toRow({ rarity: 'rare', oracle: 'Flying', power: '4', toughness: '4' })
  expect(row).toEqual([2, TAG.evasion | TAG.flying | TAG.text, 4, 4])
  const f = factsFromRow(row)
  expect(f).toMatchObject({ rarity: 'rare', power: 4, toughness: 4, full: true })
  expect(has(f, TAG.evasion)).toBe(true)
  expect(toRow({ rarity: 'common', oracle: '' })).toEqual([0, 0])
  expect(toRow({ rarity: 'uncommon', oracle: 'Other Elves you control get +1/+1.', power: '*', toughness: '2' })).toEqual([1, TAG.text, null, 2, 'Elf'])
})

it('estimates a card from its facts: rarity, removal, body for cost, curve and colours', () => {
  const vanilla = estimateScore(card(), basicFacts())
  // Type, cost and colours alone: an average card, a little above for a two-drop.
  expect(vanilla).toBeCloseTo(0.546, 3)
  const removal = estimateScore(card({ type: 'spell', typeLine: 'Instant' }), factsFromRow([0, tagBits('Destroy target creature.')]))
  expect(removal).toBeGreaterThan(vanilla + 0.03)
  const mythic = estimateScore(card({ manaValue: 4 }), factsFromRow([3, tagBits('Flying'), 5, 5]))
  expect(mythic).toBeGreaterThan(removal)
  // A weak body loses, a seven-drop loses, three colours lose, a plain land is far down.
  expect(estimateScore(card(), factsFromRow([0, TAG.text, 1, 1]))).toBeLessThan(vanilla)
  expect(estimateScore(card({ manaValue: 7 }), basicFacts())).toBeLessThan(vanilla - 0.02)
  expect(estimateScore(card({ colors: ['W', 'U', 'B'] }), basicFacts())).toBeLessThan(vanilla - 0.01)
  expect(estimateScore(card({ type: 'land', typeLine: 'Land', manaValue: 0, colors: [] }), basicFacts())).toBeLessThan(0.5)
  // Always inside the scale a pack is ranked on.
  expect(estimateScore(card({ manaValue: 9, colors: ['W', 'U', 'B'] }), factsFromRow([0, TAG.combatTrick | TAG.counter | TAG.text, 0, 1]))).toBeGreaterThanOrEqual(0.45)
})

it('a mythic or a rare planeswalker is a bomb', () => {
  expect(isBomb(factsFromRow([3, 0]), 'Creature — Dragon')).toBe(true)
  expect(isBomb(factsFromRow([2, 0]), 'Legendary Planeswalker — Ajani')).toBe(true)
  expect(isBomb(factsFromRow([2, 0]), 'Creature — Dragon')).toBe(false)
})

it('looks facts up by the full name or the front face', () => {
  const rows = { 'Front Face // Back Face': [2, 0] as [number, number], Plain: [0, 0] as [number, number] }
  expect(lookupFacts(rows, 'Front Face')?.rarity).toBe('rare')
  expect(lookupFacts(rows, 'Front Face // Back Face')?.rarity).toBe('rare')
  expect(lookupFacts(rows, 'Plain // Other')?.rarity).toBe('common')
  expect(lookupFacts(rows, 'Nobody')).toBeUndefined()
})

it('a card with two faces gets the tags of both (an adventure\'s removal, a back face\'s flying)', () => {
  const row = scryfallRow({
    name: 'Bonecrusher Giant // Stomp',
    rarity: 'rare',
    card_faces: [
      { oracle_text: 'Whenever this creature becomes the target of a spell, it deals 2 damage to that spell\'s controller.', power: '4', toughness: '3' },
      { oracle_text: 'Damage can\'t be prevented this turn. Stomp deals 2 damage to any target.' },
    ],
  })
  expect(row[0]).toBe(2)
  expect(row[1] & TAG.removal).toBeTruthy()
  expect(row.slice(2, 4)).toEqual([4, 3])
  // One face: the card's own text and stats.
  expect(scryfallRow({ name: 'Bear', rarity: 'common', oracle_text: 'Flying', power: '2', toughness: '2' })).toEqual(toRow({ rarity: 'common', oracle: 'Flying', power: '2', toughness: '2' }))
})
