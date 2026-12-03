// The deck page's card numbers, versions, swaps and matchups on games shaped like a real Sync's:
// Player.logs in Arena's shape, run through the real parser and importer (no fixture-only fields).
import { screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it } from 'vitest'
import { InMemoryCardService } from '../../core/services/cardService'
import type { ImportData } from '../../core/services/deckRepository'
import { parseLog } from '../../core/log/mtgaLogParser'
import { importParsed } from '../../core/log/toLab'
import { LAND, auth, completed, connect, expand, game, gameRes, logTime, matchRes, playing, setDeck } from '../../core/log/fixtures/logBuilders'
import { playerServices } from '../../test/playerServices'
import { renderApp } from '../../test/renderApp'

const BEARS = 2001, RUNECLAW = 2002, GROWTH = 2003, OGRE = 2004, ELK = 2005, NATURALIZE = 3001
const CARDS = new InMemoryCardService([
  { grpId: LAND, name: 'Forest', colors: [], typeLine: 'Basic Land — Forest' },
  { grpId: BEARS, name: 'Grizzly Bears', colors: ['G'], typeLine: 'Creature — Bear', manaValue: 2 },
  { grpId: RUNECLAW, name: 'Runeclaw Bear', colors: ['G'], typeLine: 'Creature — Bear', manaValue: 2 },
  { grpId: GROWTH, name: 'Giant Growth', colors: ['G'], typeLine: 'Instant', manaValue: 1 },
  { grpId: OGRE, name: 'Bad Ogre', colors: ['G'], typeLine: 'Creature — Ogre', manaValue: 3 },
  { grpId: ELK, name: 'Sturdy Elk', colors: ['G'], typeLine: 'Creature — Elk', manaValue: 3 },
  { grpId: NATURALIZE, name: 'Naturalize', colors: ['G'], typeLine: 'Instant', manaValue: 2 },
])

const HOUR = 3_600_000
/** A Player.log, match by match an hour apart; each game's kept hand is given card by card. */
class Log {
  private parts: string[] = [auth]
  private n = 0
  private main: [number, number][] = []
  private side: number[] = []
  deck(event: string, id: string, main: [number, number][], side: [number, number][] = [[NATURALIZE, 3]]) {
    this.main = main
    this.side = expand(side)
    this.parts.push(setDeck(event, id, 'Standard', main, { Sideboard: side.map(([cardId, quantity]) => ({ cardId, quantity })) }))
    return this
  }
  /** `games`: [won, the nonland cards of the kept hand] per game. */
  match(id: string, event: string, games: [boolean, number[]][]) {
    const at = Date.UTC(2026, 11, 5, 12) + this.n++ * HOUR
    const bo3 = games.length > 1
    const wins = games.filter(([w]) => w).length
    logTime(new Date(at))
    this.parts.push(playing(id, event, String(at)), connect(expand(this.main), this.side))
    games.forEach(([won, hand], i) => {
      logTime(new Date(at + (i + 1) * 600_000))
      this.parts.push(...game({ matchId: id, gameNumber: i + 1, bo3, hand: [LAND, LAND, LAND, ...hand], end: { results: [gameRes(won ? 1 : 2)] } }))
    })
    this.parts.push(completed(id, event, [...games.map(([w]) => gameRes(w ? 1 : 2)), matchRes(wins * 2 > games.length ? 1 : 2)], String(at + HOUR / 2)))
    logTime(null)
    return this
  }
  imported(): ImportData {
    const i = importParsed(parseLog(this.parts.join('\n')), CARDS)
    return { decks: i.decks, matches: i.matches, ranks: i.ranks, allDeckIds: i.allDeckIds, deletedDeckIds: i.deletedDeckIds }
  }
}

const W = true, L = false
/**
 * `std`: four matches with Runeclaw Bear (W L W L), then the list changes (−4 Runeclaw Bear,
 * +4 Giant Growth) for four Bo1 matches (W W W L) and one Bo3 (2–0).
 * Grizzly Bears is in hand in 7 games (6 won) and out of it in 3 (1 won).
 */
function edited() {
  const A: [number, number][] = [[LAND, 24], [BEARS, 32], [RUNECLAW, 4]]
  const B: [number, number][] = [[LAND, 24], [BEARS, 32], [GROWTH, 4]]
  return new Log()
    .deck('Ladder', 'std', A)
    .match('a1', 'Ladder', [[W, [BEARS]]]).match('a2', 'Ladder', [[L, [RUNECLAW]]]).match('a3', 'Ladder', [[W, [BEARS]]]).match('a4', 'Ladder', [[L, [RUNECLAW, BEARS]]])
    .deck('Ladder', 'std', B)
    .match('b1', 'Ladder', [[W, [BEARS, GROWTH]]]).match('b2', 'Ladder', [[W, [BEARS]]]).match('b3', 'Ladder', [[W, [GROWTH]]]).match('b4', 'Ladder', [[L, [GROWTH]]])
    .deck('Traditional_Ladder', 'std', B)
    .match('b5', 'Traditional_Ladder', [[W, [BEARS]], [W, [BEARS]]])
    .imported()
}

/** `sw`: Bad Ogre is in hand in 6 games (1 won) and out of it in 4 (all won); Sturdy Elk waits in the sideboard. */
function weakCard() {
  const log = new Log().deck('Ladder', 'sw', [[LAND, 24], [BEARS, 33], [OGRE, 3]], [[ELK, 3]])
  const hands: [boolean, number[]][] = [[W, [OGRE, BEARS]], [L, [OGRE]], [L, [OGRE]], [L, [OGRE]], [L, [OGRE]], [L, [OGRE, BEARS]], [W, [BEARS]], [W, [BEARS]], [W, [BEARS]], [W, []]]
  hands.forEach((g, i) => log.match(`s${i}`, 'Ladder', [g]))
  return log.imported()
}

const open = (data: ImportData, path: string) => renderApp(path, { ...playerServices(data), cards: CARDS })
afterEach(() => { localStorage.clear(); sessionStorage.clear() })

describe('deck list tab on a player’s own games', () => {
  it('shows each card’s win rate when drawn and in the opening hand, with the games behind it, and none from too few games', async () => {
    open(edited(), '/app/decks/std/list')
    const row = (await screen.findByText('Grizzly Bears')).closest('li')!
    expect(within(row).getByText(/86% when drawn \(7 games\)/)).toBeInTheDocument()
    expect(within(row).getByText(/86% in opening hand \(7\)/)).toBeInTheDocument()
    // Giant Growth: 3 games. Enough for the opening hand (3), not for "when drawn" (4).
    const growth = screen.getByText('Giant Growth').closest('li')!
    expect(within(growth).getByText(/67% in opening hand \(3\)/)).toBeInTheDocument()
    expect(within(growth).queryByText(/when drawn/)).toBeNull()
    expect(screen.getByText(/shown from 4 games/)).toBeInTheDocument()
  })

  it('shows the list’s size, lands, average mana value and mana curve', async () => {
    open(edited(), '/app/decks/std/list')
    expect(await screen.findByText('60 cards · 24 lands · average mana value 1.9')).toBeInTheDocument()
    const curve = screen.getByRole('list', { name: 'Mana curve' })
    expect(within(curve).getByLabelText('4 cards at mana value 1')).toBeInTheDocument()
    expect(within(curve).getByLabelText('32 cards at mana value 2')).toBeInTheDocument()
    expect(screen.getByText('Green 100%')).toBeInTheDocument()
  })

  it('the match type filter narrows the numbers: two Bo3 games are too few for a rate', async () => {
    open(edited(), '/app/decks/std/list?bo=Bo3')
    const row = (await screen.findByText('Grizzly Bears')).closest('li')!
    expect(within(row).queryByText(/when drawn/)).toBeNull()
  })
})

describe('version history from the games', () => {
  it('lists each version of the list with the cards in and out and the win rate before and after', async () => {
    open(edited(), '/app/decks/std')
    const card = (await screen.findByRole('heading', { level: 2, name: 'Changes' })).closest('.panel-card') as HTMLElement
    const v2 = within(card).getByRole('heading', { level: 3, name: /Version 2/ }).closest('li')!
    expect(within(v2).getByText('Giant Growth')).toBeInTheDocument()
    expect(within(v2).getByText('Runeclaw Bear')).toBeInTheDocument()
    expect(within(v2).getByText('Win rate 50% in 4 matches before → 80% in 5 after')).toBeInTheDocument()
    const v1 = within(card).getByRole('heading', { level: 3, name: /Version 1 · first played/ }).closest('li')!
    expect(within(v1).getByText('4 matches · 2–2 (50%)')).toBeInTheDocument()
  })

  it('under a filter the versions keep their numbers and say when there are too few matches to compare', async () => {
    open(edited(), '/app/decks/std?bo=Bo3')
    const card = (await screen.findByRole('heading', { level: 2, name: 'Changes' })).closest('.panel-card') as HTMLElement
    expect(within(card).getByRole('heading', { level: 3, name: /Version 2/ })).toBeInTheDocument()
    expect(within(card).getByText('Not enough matches yet to compare win rates (0 before, 1 after; 3 each needed).')).toBeInTheDocument()
  })
})

describe('most played and matchups', () => {
  it('Most played says so when no casts were seen', async () => {
    open(edited(), '/app/decks/std')
    const card = (await screen.findByRole('heading', { level: 2, name: 'Most played' })).closest('.panel-card') as HTMLElement
    expect(within(card).getByText('No cards cast in these games yet.')).toBeInTheDocument()
  })

  it('the deck has a Matchups view, by opponent label, with the record and the games behind it', async () => {
    open(edited(), '/app/decks/std/matchups')
    expect(await screen.findByRole('heading', { level: 2, name: 'Matchups' })).toBeInTheDocument()
    const row = screen.getByText('Unknown deck').closest('li')!
    expect(within(row).getByText('10 games')).toBeInTheDocument()
    expect(within(row).getByText('7–3')).toBeInTheDocument()
    expect(within(row).getByText('70%')).toBeInTheDocument()
  })
})

describe('swaps, key cards and Keep', () => {
  it('the suggested list names the cut and a card to try from the sideboard, with the reason in the player’s numbers', async () => {
    open(weakCard(), '/app/decks/sw/list')
    await userEvent.click(await screen.findByRole('button', { name: 'Suggested list' }))
    const swap = screen.getByRole('list', { name: 'Suggested swaps' })
    expect(within(swap).getByText('Bad Ogre')).toBeInTheDocument()
    expect(within(swap).getByText('Sturdy Elk')).toBeInTheDocument()
    expect(within(swap).getByText(/17% win rate when drawn over 6 games, against 50% for the deck\./)).toBeInTheDocument()
    expect(within(swap).getByText(/Already in your sideboard\./)).toBeInTheDocument()
    expect(screen.getByText('Export and Copy use your current list.')).toBeInTheDocument()
  })

  it('"Try another card" with no other idea, or "Keep", takes the swap away; dismissed swaps can be restored', async () => {
    open(weakCard(), '/app/decks/sw/list')
    await userEvent.click(await screen.findByRole('button', { name: 'Suggested list' }))
    await userEvent.click(screen.getByRole('button', { name: 'Keep Bad Ogre' }))
    expect(screen.queryByRole('list', { name: 'Suggested swaps' })).toBeNull()
    await userEvent.click(screen.getByRole('button', { name: 'Show dismissed (1)' }))
    await userEvent.click(screen.getByRole('button', { name: /Restore/ }))
    expect(screen.getByRole('list', { name: 'Suggested swaps' })).toBeInTheDocument()
  })

  it('Suggestions: the plan, the cut with "Keep this card", and a kept card becomes a key card that is backed up instead', async () => {
    open(weakCard(), '/app/decks/sw/suggestions')
    expect(await screen.findByText('Plan: Mono-green Bear tribal aggro')).toBeInTheDocument()
    expect(screen.getByText('Consider cutting Bad Ogre')).toBeInTheDocument()
    const ideas = screen.getByRole('heading', { level: 3, name: 'Ideas to test' }).closest('section')!
    expect(within(ideas).getByText('Sturdy Elk')).toBeInTheDocument()
    // The builder's games have no casts, so Bad Ogre is also "stuck in hand": both tips offer Keep.
    await userEvent.click(screen.getAllByRole('button', { name: 'Keep this card: Bad Ogre' })[0])
    expect(screen.queryByText('Consider cutting Bad Ogre')).toBeNull()
    expect(screen.getByText('Back up Bad Ogre')).toBeInTheDocument()
    const keys = screen.getByRole('list', { name: 'Key cards' })
    await userEvent.click(within(keys).getByRole('button', { name: 'Stop keeping Bad Ogre' }))
    expect(screen.getByText('Consider cutting Bad Ogre')).toBeInTheDocument()
  })

  it('a deck with too few games says how many more it needs', async () => {
    const few = new Log().deck('Ladder', 'new', [[LAND, 24], [BEARS, 36]]).match('n1', 'Ladder', [[W, [BEARS]]]).match('n2', 'Ladder', [[L, [BEARS]]]).imported()
    open(few, '/app/decks/new/suggestions')
    expect(await screen.findByText('Play 3 more games with this deck for card suggestions (2 so far).')).toBeInTheDocument()
  })
})

describe('demo data', () => {
  it.each([['overview', 'Most played'], ['overview', 'Changes'], ['matchups', 'Matchups'], ['list', 'Decklist'], ['suggestions', 'Suggestions']])('/app/decks/ember-rush/%s shows %s', async (tab, heading) => {
    renderApp(`/app/decks/ember-rush/${tab}`)
    expect(await screen.findByRole('heading', { level: 2, name: heading })).toBeInTheDocument()
  })

  it('demo decks have a version history too', async () => {
    renderApp('/app/decks/ember-rush')
    const card = (await screen.findByRole('heading', { level: 2, name: 'Changes' })).closest('.panel-card') as HTMLElement
    expect(within(card).getByRole('heading', { level: 3, name: /Version 2/ })).toBeInTheDocument()
  })
})
