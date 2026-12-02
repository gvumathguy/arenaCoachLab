import { expect, it } from 'vitest'
import { DraftLogReader, rankPack } from './draftLog'

const line = (o: unknown) => `[UnityCrossThreadLogger]==> Event ${JSON.stringify(o)}`

it('follows a Quick Draft: packs, picks counted once, completion', () => {
  const r = new DraftLogReader()
  expect(r.feed([line({ EventName: 'QuickDraft_DSK_20241001', DraftPack: ['1', '2', '3'], PackNumber: 0, PickNumber: 0 })])).toBe(true)
  expect(r.state).toMatchObject({ event: 'QuickDraft_DSK_20241001', setCode: 'DSK', pack: [1, 2, 3], packNumber: 1, pickNumber: 1, picked: [] })
  r.feed([line({ EventId: 'QuickDraft_DSK_20241001', PickInfo: { CardId: 2, PackNumber: 1, PickNumber: 1 } })])
  r.feed([line({ EventId: 'QuickDraft_DSK_20241001', PickInfo: { CardId: 2, PackNumber: 1, PickNumber: 1 } })])
  expect(r.state?.picked).toEqual([2])
  r.feed([line({ DraftPack: [4, 5], PackNumber: 0, PickNumber: 1, EventName: 'QuickDraft_DSK_20241001' })])
  expect(r.state).toMatchObject({ pickNumber: 2, pack: [4, 5], picked: [2] })
  r.feed([line({ DraftStatus: 'Completed', PickedCards: [2, 5] })])
  expect(r.state).toMatchObject({ complete: true, picked: [2, 5], pack: [] })
})

it('follows a Premier Draft notify and a JSON-string payload', () => {
  const r = new DraftLogReader()
  r.feed([line({ Payload: JSON.stringify({ PackCards: '10,11,12', SelfPack: 1, SelfPick: 1 }) })])
  expect(r.state).toMatchObject({ pack: [10, 11, 12], packNumber: 1, pickNumber: 1 })
})

it('reads a Sealed pool as complete with no picks', () => {
  const r = new DraftLogReader()
  r.feed([line({ InternalEventName: 'Sealed_DSK_20241001', CurrentModule: 'DeckSelect', CardPool: Array.from({ length: 84 }, (_, i) => i + 1) })])
  expect(r.state).toMatchObject({ sealed: true, complete: true })
  expect(r.state?.picked).toHaveLength(84)
})

it('a match starting ends the draft view; garbage never throws', () => {
  const r = new DraftLogReader()
  r.feed([line({ DraftPack: [1], PackNumber: 0, PickNumber: 0, EventName: 'QuickDraft_X_1' })])
  r.feed(['MatchGameRoomStateChangedEvent {', '{{{ not json'])
  expect(r.state).toBeNull()
})

it('ranks cards in your colors first', () => {
  const pack = [
    { grpId: 1, colors: ['G'], manaValue: 3, type: 'creature' },
    { grpId: 2, colors: ['R'], manaValue: 2, type: 'creature' },
  ]
  const picked = Array.from({ length: 5 }, () => ({ colors: ['R'] }))
  expect(rankPack(pack, picked).map((c) => c.grpId)).toEqual([2, 1])
})

it('remembers the first pack of the draft (pack 1 pick 1) for the whole draft', () => {
  const r = new DraftLogReader()
  r.feed([line({ EventName: 'QuickDraft_DSK_1', DraftPack: [1, 2, 3], PackNumber: 0, PickNumber: 0 })])
  r.feed([line({ EventId: 'QuickDraft_DSK_1', PickInfo: { CardId: 2, PackNumber: 1, PickNumber: 1 } })])
  r.feed([line({ EventName: 'QuickDraft_DSK_1', DraftPack: [4, 5], PackNumber: 0, PickNumber: 1 })])
  expect(r.state?.firstPack).toEqual([1, 2, 3])
  const p = new DraftLogReader()
  p.feed([line({ Payload: JSON.stringify({ PackCards: '10,11,12', SelfPack: 1, SelfPick: 1 }) })])
  expect(p.state?.firstPack).toEqual([10, 11, 12])
  // Opened mid-draft (no pack 1 pick 1 in the log): none.
  const m = new DraftLogReader()
  m.feed([line({ EventName: 'QuickDraft_DSK_2', DraftPack: [7], PackNumber: 1, PickNumber: 3, PickedCards: [1, 2] })])
  expect(m.state?.firstPack).toBeUndefined()
})
