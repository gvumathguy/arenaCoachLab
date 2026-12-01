import { describe, expect, it } from 'vitest'
import { DraftAggregator, GameAggregator, mergeRatings, splitCsv } from './ratingsAggregate'

it('splits CSV lines, quoted names with commas included, and can stop early', () => {
  expect(splitCsv('a,b,c')).toEqual(['a', 'b', 'c'])
  expect(splitCsv('won,"deck_Sheoldred, the Apocalypse",x')).toEqual(['won', 'deck_Sheoldred, the Apocalypse', 'x'])
  expect(splitCsv('a,"b ""q"" c",d')).toEqual(['a', 'b "q" c', 'd'])
  expect(splitCsv('a,b,c,d,e', 2)).toEqual(['a', 'b'])
  expect(splitCsv('"x,y",b,c', 1)).toEqual(['x,y'])
})

describe('game data', () => {
  const header = 'expansion,won,"deck_Shock, Jr.",opening_hand_Shock\\, Jr.'
  it('computes win rate when drawn, in the deck, and the baseline', () => {
    const g = new GameAggregator()
    g.add('expansion,won,deck_Shock,opening_hand_Shock,drawn_Shock,deck_Bear,opening_hand_Bear,drawn_Bear')
    g.add('X,True,1,1,0,1,0,0') // Shock in hand, won; Bear in deck not drawn
    g.add('X,False,1,0,1,1,0,1') // Shock drawn, lost; Bear drawn, lost
    g.add('X,True,0,0,0,1,1,0') // Bear in hand, won
    g.add('X,True,2,0,0,0,0,0') // Shock in deck only, won
    const r = g.result(1)
    expect(r.games).toBe(4)
    expect(r.baseline).toBe(0.75)
    expect(r.cards.Shock).toEqual({ gih: 0.5, gihGames: 2, gp: 0.6667, gpGames: 3 })
    expect(r.cards.Bear).toEqual({ gih: 0.5, gihGames: 2, gp: 0.6667, gpGames: 3 })
    expect(header).toContain('Shock') // names with commas arrive quoted in the header
  })
  it('leaves out rates with too few games', () => {
    const g = new GameAggregator()
    g.add('won,deck_A,opening_hand_A,drawn_A')
    g.add('True,1,1,0')
    expect(g.result(2).cards).toEqual({})
  })
  it('refuses a file without a won column', () => {
    expect(() => new GameAggregator().add('a,b')).toThrow(/won/)
  })
})

describe('draft data', () => {
  it('averages pick position (from 1) per card', () => {
    const d = new DraftAggregator()
    d.add('expansion,event_type,draft_id,pack_number,pick_number,pick,pack_card_A,pack_card_B')
    d.add('X,P,1,0,0,A,1,1')
    d.add('X,P,2,0,2,A,0,1')
    d.add('X,P,3,0,1,B,0,1')
    expect(d.result(1)).toEqual({ A: { ata: 2, picks: 2 }, B: { ata: 2, picks: 1 } })
    expect(d.result(2)).toEqual({ A: { ata: 2, picks: 2 } })
  })
})

it('merges game and pick numbers per card', () => {
  expect(mergeRatings({ A: { gih: 0.6, gihGames: 900 } }, { A: { ata: 3.2, picks: 500 }, B: { ata: 9, picks: 400 } })).toEqual({
    A: { gih: 0.6, gihGames: 900, ata: 3.2, picks: 500 },
    B: { ata: 9, picks: 400 },
  })
})
