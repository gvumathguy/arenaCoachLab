// One game short of each minimum, the deck page shows a count and no percentage; at the minimum, the percentage.
import { render, screen, within } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'
import { deckCardStats, type DeckCardStat } from '../../core/analysis/deckCards'
import type { Deck, DeckSnapshot, ManaColor, MatchResult } from '../../core/models'
import { createFakeServices, ServicesProvider } from '../../core/services/appServices'
import { InMemoryCardService } from '../../core/services/cardService'
import { InMemoryDeckRepository } from '../../core/services/deckRepository'
import { renderApp } from '../../test/renderApp'
import { DeckList } from './DeckList'
import { DeckMatchups, MostPlayed } from './DeckViews'

afterEach(() => { localStorage.clear(); sessionStorage.clear() })

let n = 0
const g = (won: boolean, x: Partial<MatchResult> = {}): MatchResult => ({ id: `g${n}`, matchId: `g${n}`, deckId: 'd', playedAt: new Date(Date.UTC(2026, 10, 1, 0, n++)).toISOString(), won, opponentColors: [], turns: 6, gameNo: 1, drawn: [], opening: [], cast: [], ...x })
const deck: Deck = { id: 'd', name: 'Burn', format: 'Standard', colors: ['R'], cards: [{ name: 'Ogre', count: 3, colors: ['R'], type: 'creature', manaValue: 3 }, { name: 'Mountain', count: 22, colors: [], type: 'land' }] }
const wrap = (ui: React.ReactNode) => render(<ServicesProvider services={createFakeServices()}>{ui}</ServicesProvider>)
const stat = (x: Partial<DeckCardStat>): DeckCardStat => ({ card: 'Ogre', available: 10, drawn: 0, winRateDrawn: null, notDrawn: 0, winRateNotDrawn: null, impact: null, opened: 0, winRateOpened: null, castGames: 0, winRateCast: null, casts: 0, stuck: 0, ...x })

describe('deck list rows', () => {
  const row = (s: Partial<DeckCardStat>) => {
    wrap(<DeckList deck={deck} stats={new Map([['Ogre', stat(s)]])} />)
    return screen.getByText('Ogre').closest('li')!
  }
  it('3 games drawn: no "when drawn" rate; 4: the rate with its games', () => {
    expect(within(row({ drawn: 3, winRateDrawn: 1 })).queryByText(/when drawn/)).toBeNull()
  })
  it('4 games drawn: the rate with its games', () => {
    expect(within(row({ drawn: 4, winRateDrawn: 0.75 })).getByText('75% when drawn (4 games)')).toBeInTheDocument()
  })
  it('2 opening hands: no rate; 3: the rate', () => {
    expect(within(row({ opened: 2, winRateOpened: 1 })).queryByText(/opening hand/)).toBeNull()
  })
  it('3 opening hands: the rate with its games', () => {
    expect(within(row({ opened: 3, winRateOpened: 1 / 3 })).getByText('33% in opening hand (3)')).toBeInTheDocument()
  })
})

describe('most played', () => {
  const played = (castGames: number) => {
    wrap(<MostPlayed stats={deckCardStats(Array.from({ length: castGames }, (_, i) => g(i === 0, { drawn: ['Ogre'], cast: ['Ogre'] })))} />)
    return screen.getByText('Ogre').closest('li')!
  }
  it('cast in 3 games: the count, no win rate', () => {
    const li = played(3)
    expect(within(li).getByText('cast 3× in 3 games')).toBeInTheDocument()
    expect(within(li).getByText('too few games')).toBeInTheDocument()
    expect(within(li).queryByText(/%/)).toBeNull()
  })
  it('cast in 4 games: the win rate', () => {
    expect(within(played(4)).getByText('25% won')).toBeInTheDocument()
  })
  it('says how many games recorded casts when some did not', () => {
    wrap(<MostPlayed stats={deckCardStats([g(true, { drawn: ['Ogre'], cast: ['Ogre'] }), g(true, { drawn: ['Ogre'], cast: undefined })])} />)
    expect(screen.getByText(/From the 1 game with casts recorded \(of 2;/)).toBeInTheDocument()
  })
})

describe('matchups', () => {
  const vs = (colors: ManaColor[], wins: number, losses: number) => [...Array.from({ length: wins }, () => g(true, { opponentColors: colors })), ...Array.from({ length: losses }, () => g(false, { opponentColors: colors }))]
  it('4 games against a deck type: the record, no percentage; 5: the percentage', () => {
    wrap(<DeckMatchups games={[...vs(['U'], 3, 1), ...vs(['G'], 3, 2)]} />)
    const blue = screen.getByText('Mono-Blue').closest('li')!
    expect(within(blue).getByText('3–1')).toBeInTheDocument()
    expect(within(blue).queryByText(/%/)).toBeNull()
    expect(within(screen.getByText('Mono-Green').closest('li')!).getByText('60%')).toBeInTheDocument()
  })
  it('names a best and a worst matchup only when they differ, and never the unknown deck', () => {
    wrap(<DeckMatchups games={[...vs(['U'], 4, 1), ...vs(['G'], 1, 4), ...vs([], 0, 9)]} />)
    expect(screen.getByText(/Best against Mono-Blue \(80% of 5 games\), worst against Mono-Green \(20% of 5\)\./)).toBeInTheDocument()
  })
  it('two matchups with the same rate: no best or worst', () => {
    wrap(<DeckMatchups games={[...vs(['U'], 3, 2), ...vs(['G'], 3, 2)]} />)
    expect(screen.queryByText(/Best against/)).toBeNull()
  })
})

describe('version history on the page', () => {
  const A: DeckSnapshot = { main: [['Ogre', 3], ['Mountain', 22]] }
  const B: DeckSnapshot = { main: [['Ogre', 2], ['Goblin', 1], ['Mountain', 22]] }
  const open = (games: MatchResult[]) => {
    const services = createFakeServices({ stepMs: 0, delayMs: 0 })
    renderApp('/app/decks/d', { ...services, decks: new InMemoryDeckRepository([deck], games) })
  }
  const card = async () => (await screen.findByRole('heading', { level: 2, name: 'Changes' })).closest('.panel-card') as HTMLElement

  it('the win rates before and after are each side’s own: 1 of 3 before, 3 of 3 after', async () => {
    open([g(true, { list: A }), g(false, { list: A }), g(false, { list: A }), g(true, { list: B }), g(true, { list: B }), g(true, { list: B })])
    expect(within(await card()).getByText('Win rate 33% in 3 matches before → 100% in 3 after')).toBeInTheDocument()
  })
  it('2 decided matches on one side: no percentages, and it says how many are needed', async () => {
    open([g(true, { list: A }), g(false, { list: A }), g(true, { list: B }), g(true, { list: B }), g(true, { list: B })])
    const c = await card()
    expect(within(c).getByText('Not enough matches yet to compare win rates (2 before, 3 after; 3 each needed).')).toBeInTheDocument()
    expect(within(c).getByText('2 matches · 1–1')).toBeInTheDocument()
  })
  it('matches synced before lists were kept are counted and said, and version 1 is the first with a list', async () => {
    open([g(true, {}), g(false, {}), g(true, { list: A })])
    const c = await card()
    expect(within(c).getByRole('heading', { level: 3, name: /Version 1 · first match with a saved list/ })).toBeInTheDocument()
    expect(within(c).getByText('2 earlier matches were synced without a list, so changes before this one aren’t known.')).toBeInTheDocument()
  })
  it('with a list on every match it is plainly the first played', async () => {
    open([g(true, { list: A })])
    expect(within(await card()).getByRole('heading', { level: 3, name: /Version 1 · first played/ })).toBeInTheDocument()
  })

  it('waits for the card list rather than showing cards by number', async () => {
    class Loading extends InMemoryCardService { ready = () => new Promise<void>(() => {}) }
    const services = createFakeServices({ stepMs: 0, delayMs: 0 })
    renderApp('/app/decks/d', { ...services, cards: new Loading(), decks: new InMemoryDeckRepository([deck], [g(true, { list: { main: [[999, 3]] } }), g(true, { list: { main: [[998, 3]] } })]) })
    const c = await card()
    expect(within(c).getByText('Loading card names…')).toBeInTheDocument()
    expect(within(c).queryByText(/Card #/)).toBeNull()
  })
})
