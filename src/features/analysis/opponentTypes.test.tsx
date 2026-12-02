// Opponent decks on games shaped like a real Sync's: colors and the cards shown,
// no label of their own (only demo games carry one).
import { screen, within } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { matchups } from '../../core/analysis/matchups'
import { sideboardPlans } from '../../core/analysis/sideboard'
import { labelOpponents } from '../../core/analysis/archetypes'
import type { CardInfo } from '../../core/cards/cardInfo'
import { DEMO_ARCHETYPES } from '../../core/data/opponents'
import { toCsv, toJson } from '../../core/export'
import type { Deck, ManaColor, MatchResult } from '../../core/models'
import { createFakeServices } from '../../core/services/appServices'
import { InMemoryCardService } from '../../core/services/cardService'
import { InMemoryDeckRepository } from '../../core/services/deckRepository'
import { renderApp } from '../../test/renderApp'

const card = (grpId: number, name: string, typeLine: string, manaValue: number, colors: string): CardInfo => ({ grpId, name, typeLine, manaValue, colors: [...colors] as ManaColor[] })
const CARDS = [
  card(1, 'Abrupt Decay', 'Instant', 2, 'BG'),
  card(2, 'Professor Dellian Fel', 'Legendary Creature - Human Warlock', 4, 'BG'),
  card(3, 'Glissa Sunslayer', 'Legendary Creature - Phyrexian Zombie Elf', 3, 'BG'),
  card(4, 'Mosswood Dreadknight', 'Creature - Human Knight', 2, 'G'),
  card(5, 'Sheoldred, the Apocalypse', 'Legendary Creature - Phyrexian Praetor', 4, 'B'),
  card(6, 'Tear Asunder', 'Instant', 2, 'G'),
  card(7, 'No More Lies', 'Instant', 2, 'WU'),
  card(8, 'Memory Deluge', 'Instant', 4, 'U'),
  card(9, 'Supreme Verdict', 'Sorcery', 4, 'WU'),
  card(10, 'The Wandering Emperor', 'Legendary Planeswalker', 4, 'W'),
  card(11, 'Shock', 'Instant', 1, 'R'),
  card(12, 'Llanowar Elves', 'Creature - Elf Druid', 1, 'G'),
  card(13, 'Invoke Despair', 'Sorcery', 4, 'B'),
  card(14, 'Absorb', 'Instant', 3, 'WU'),
  card(15, 'March of Otherworldly Light', 'Instant', 1, 'W'),
]
const DECK: Deck = { id: 'mine', name: 'My Pioneer deck', format: 'Pioneer', colors: ['R'], cards: [], source: 'arena' }
const MIDRANGE = ['Glissa Sunslayer', 'Mosswood Dreadknight', 'Sheoldred, the Apocalypse', 'Tear Asunder', 'Llanowar Elves', 'Invoke Despair']
const CONTROL = ['No More Lies', 'Memory Deluge', 'Supreme Verdict', 'The Wandering Emperor', 'Absorb', 'March of Otherworldly Light']
let day = 1
const game = (p: Partial<MatchResult>): MatchResult => ({ id: `g${day}`, matchId: p.id ?? `g${day}`, deckId: 'mine', playedAt: `2026-11-${String(day++).padStart(2, '0')}T10:00:00Z`, won: true, opponentColors: [], onPlay: true, turns: 7, bo: 'Bo1', gameNo: 1, opponentName: 'Rival#12345', ...p })
const GAMES: MatchResult[] = [
  game({ id: 'rock', opponentColors: ['B', 'G'], opponentCards: ['Abrupt Decay', 'Professor Dellian Fel'] }),
  game({ id: 'mid', opponentColors: ['B', 'G'], opponentCards: MIDRANGE }),
  game({ id: 'few', opponentColors: ['R'], opponentCards: ['Shock'] }),
  game({ id: 'old', opponentColors: ['U'] }), // saved before the cards shown were kept
  game({ id: 'none' }),
  // A Bo3 against a control deck no archetype names: lost game 1, won game 2 after sideboarding.
  game({ id: 'bo3', matchId: 'bo3', bo: 'Bo3', won: false, opponentColors: ['W', 'U'], opponentCards: CONTROL.slice(0, 3) }),
  game({ id: 'bo3-g2', matchId: 'bo3', bo: 'Bo3', gameNo: 2, postBoard: true, opponentColors: ['W', 'U'], opponentCards: CONTROL.slice(3), sideboard: { in: ['Duress'], out: ['Shock'] } }),
]
const cards = new InMemoryCardService(CARDS)
const services = () => ({ ...createFakeServices({ stepMs: 0, delayMs: 0, pro: true }), decks: new InMemoryDeckRepository([DECK], GAMES), cards })
const labelled = () => labelOpponents(GAMES, DEMO_ARCHETYPES, () => 'Pioneer', cards.byName)
const rowOf = (table: HTMLElement, text: string | RegExp) => within(table).getAllByRole('row').find((r) => within(r).queryAllByText(text).length)!

describe('opponent decks on synced games', () => {
  it('Games tab: the archetype name with the type under it, else the type, else the colors', async () => {
    renderApp('/app/analysis/games', services())
    const t = await screen.findByRole('table', { name: /every game/i })
    await within(t).findAllByText('White-Blue Control') // the card list has loaded
    const cells = within(t).getAllByRole('row').slice(1).map((r) => within(r).getAllByRole('cell')[2])
    // Newest first; the deck, then who it was (without Arena's #number), small.
    expect(cells.map((c) => c.querySelector('.a-opp__deck')!.textContent)).toEqual(['White-Blue Control', 'White-Blue Control', 'Unknown deck', 'Mono-Blue', 'Mono-Red', 'Green-Black Midrange', 'The Rock (Golgari Control)Green-Black Midrange'])
    expect(cells.at(-1)!.querySelector('.opp-name__type')).toHaveTextContent('Green-Black Midrange')
    for (const c of cells) expect(c.querySelector('.a-opp__who')).toHaveTextContent(/^Rival$/)
    // A row's link names the deck.
    expect(within(t).getAllByRole('link').at(-2)).toHaveAccessibleName(/vs Green-Black Midrange/)
  })

  it('Matchups tab: says how decks without an archetype name are labelled', async () => {
    renderApp('/app/analysis/matchups', services())
    const t = await screen.findByRole('table', { name: /matchups/i })
    expect(within(t).getAllByRole('row').slice(1).map((r) => within(r).getAllByRole('cell')[0].textContent)).toContain('Green-Black Midrange')
    expect(screen.getByText(/other decks go by their colors and the play style their cards point to/i)).toHaveTextContent(/colors alone when too few of their cards were seen/i)
  })

  it('Sideboard tab: counts the games of an opponent that has no archetype name', async () => {
    renderApp('/app/analysis/sideboard', services())
    const help = await screen.findByRole('table', { name: /did sideboarding help/i })
    const cellsOf = within(rowOf(help, 'White-Blue Control')).getAllByRole('cell').map((c) => c.textContent)
    expect(cellsOf).toEqual(['White-Blue Control', '1', '0%', '1', '100%', '+100 pts'])
    const plans = screen.getByRole('table', { name: /sideboard plans/i })
    expect(within(rowOf(plans, 'White-Blue Control')).getAllByRole('cell')[1]).toHaveTextContent('+Duress')
  })

  it('deck page: recent games name the opponent deck with its type', async () => {
    renderApp('/app/decks/mine', services())
    const list = await screen.findByRole('list', { name: /recent games/i })
    const rows = within(list).getAllByRole('listitem').map((li) => li.querySelector('.games__meta')!.textContent)
    // Newest first; a game where nothing was seen keeps its play/draw line.
    expect(rows).toEqual([
      'White-Blue Control · turn 7',
      'White-Blue Control · turn 7',
      'On the play · turn 7',
      'Mono-Blue · turn 7',
      'Mono-Red · turn 7',
      'Green-Black Midrange · turn 7',
      'The Rock (Golgari Control) · Green-Black Midrange · turn 7',
    ])
  })

  it('match page: the title names the deck, with the type under an archetype name', async () => {
    const a = renderApp('/app/matches/mid', services())
    expect(await screen.findByRole('heading', { level: 1 })).toHaveTextContent(/vs Green-Black Midrange$/)
    a.unmount()
    renderApp('/app/matches/rock', services())
    const h = await screen.findByRole('heading', { level: 1 })
    expect(h).toHaveTextContent('vs The Rock (Golgari Control)')
    expect(h.querySelector('.opp-name__type')).toHaveTextContent('Green-Black Midrange')
  })
})

describe('grouping and export', () => {
  it('matchups group by one label and mark only list names (for the MTGTop8 credit)', () => {
    const m = matchups(labelled())
    expect(m.map((x) => [x.archetype, x.games, x.deckType])).toEqual([
      ['White-Blue Control', 2, undefined],
      ['Green-Black Midrange', 1, undefined],
      ['Mono-Blue', 1, undefined],
      ['Mono-Red', 1, undefined],
      ['The Rock (Golgari Control)', 1, 'Green-Black Midrange'],
      ['Unknown deck', 1, undefined],
    ])
  })

  it('sideboard plans group by the same label, never a dash', () => {
    expect(sideboardPlans(labelled()).map((p) => p.opp)).toEqual(['White-Blue Control'])
    expect(sideboardPlans(GAMES).map((p) => p.opp)).toEqual(['White-Blue'])
  })

  it('export: the opponent, the archetype name and the deck type in their own columns', () => {
    const games = labelled()
    const [head, ...rows] = toCsv(games, [DECK]).trim().split('\n')
    expect(head).toBe('date,deck,format,event,bo,game,result,score,play,opponent,opponent_archetype,opponent_deck_type,turns,minutes')
    expect(rows[0]).toContain(',Rival#12345,The Rock (Golgari Control),Green-Black Midrange,')
    expect(rows[1]).toContain(',Rival#12345,,Green-Black Midrange,')
    expect(rows[2]).toContain(',Rival#12345,,Mono-Red,')
    expect(rows[4]).toContain(',Rival#12345,,,')
    expect(JSON.parse(toJson(games, [DECK]))[0]).toMatchObject({ opponent: 'Rival#12345', opponent_archetype: 'The Rock (Golgari Control)', opponent_deck_type: 'Green-Black Midrange' })
  })
})
