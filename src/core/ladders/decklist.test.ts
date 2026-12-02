import { describe, expect, it } from 'vitest'
import {
  copyLimit, decklistFormatAt, decklistTextProblem, decklistProblems, decklistSizeRule, decklistSummary, makeDecklist, MAX_DECKLIST_TEXT, mayChangeDecklist, mayReadDecklists,
  parseArenaDecklist, toArenaText,
} from './decklist'
import type { LadderSettings } from '../models'

const lines = (n: number, each = 4) => Array.from({ length: n }, (_, i) => `${each} Card ${i + 1} (SET) ${i + 1}`).join('\n')
const SIXTY = `Deck\n${lines(10)}\n20 Mountain (ANB) 115`

describe('parseArenaDecklist', () => {
  it('reads sections, the About name, and each card’s printing', () => {
    const d = parseArenaDecklist('About\nName Burn\n\nDeck\n4 Lightning Strike (m19) 152\n20 Mountain\n\nSideboard\n2 Abrade (DMU) 114\n')
    expect(d.deckName).toBe('Burn')
    expect(d.deck).toEqual([{ count: 4, name: 'Lightning Strike', set: 'M19', number: '152' }, { count: 20, name: 'Mountain' }])
    expect(d.sideboard).toEqual([{ count: 2, name: 'Abrade', set: 'DMU', number: '114' }])
    expect(d.unreadable).toEqual([])
  })
  it('reads Commander and Companion sections', () => {
    const d = parseArenaDecklist('Commander\n1 Atraxa, Grand Unifier (ONE) 196\n\nCompanion\n1 Jegantha, the Wellspring\n\nDeck\n1 Island')
    expect(d.commander.map((c) => c.name)).toEqual(['Atraxa, Grand Unifier'])
    expect(d.companion.map((c) => c.name)).toEqual(['Jegantha, the Wellspring'])
    expect(d.deck).toHaveLength(1)
  })
  it('the old export has no headers: a blank line starts the sideboard', () => {
    const d = parseArenaDecklist('4 Shock\r\n20 Mountain\r\n\r\n3 Abrade')
    expect(d.deck.map((c) => c.count)).toEqual([4, 20])
    expect(d.sideboard).toEqual([{ count: 3, name: 'Abrade' }])
  })
  it('two printings of a card count together, and bad lines are kept with their number', () => {
    const d = parseArenaDecklist('Deck\n2 Shock (M21) 159\n2 shock (STA) 44\nnot a card\n0 Nothing')
    expect(d.deck).toEqual([{ count: 4, name: 'Shock', set: 'M21', number: '159' }])
    expect(d.unreadable).toEqual([{ line: 4, text: 'not a card' }, { line: 5, text: '0 Nothing' }])
  })
  it('goes back out in Arena’s export format', () => {
    const text = 'About\nName Burn\n\nDeck\n4 Shock (M21) 159\n\nSideboard\n2 Abrade'
    expect(toArenaText(parseArenaDecklist(text))).toBe(text)
  })
})

describe('copyLimit', () => {
  it('basics and any-number cards are unlimited; some cards carry their own number', () => {
    expect(copyLimit('Snow-Covered Forest', 4)).toBe(999)
    expect(copyLimit('Hare Apparent', 4)).toBe(999)
    expect(copyLimit('Seven Dwarves', 4)).toBe(7)
    expect(copyLimit('Shock', 4)).toBe(4)
    expect(copyLimit('New Card', 1, 'A deck can have up to nine cards named New Card.')).toBe(9)
    expect(copyLimit('New Card', 1, 'A deck can have any number of cards named New Card.')).toBe(999)
  })
})

describe('decklistProblems', () => {
  it('an empty paste asks for the list', () => {
    expect(decklistProblems(parseArenaDecklist('  '), 'Standard')).toEqual(['Paste your decklist: in Arena, open the deck, then Export (it copies the list).'])
  })
  it('a 60-card deck with a 15-card sideboard fits', () => {
    expect(decklistProblems(parseArenaDecklist(`${SIXTY}\n\nSideboard\n15 Island`), 'Standard')).toEqual([])
  })
  it('too few cards, too big a sideboard, too many copies, a commander', () => {
    const d = parseArenaDecklist(`Commander\n1 Boss\n\nDeck\n5 Shock\n3 Bolt\n\nSideboard\n16 Mountain\n2 Bolt`)
    expect(decklistProblems(d, 'Pioneer')).toEqual([
      'Pioneer decks have no commander: take out the Commander section.',
      'The deck has 8 cards; Pioneer decks need at least 60.',
      'The sideboard has 18 cards; it takes up to 15.',
      'More than 4 copies (deck and sideboard together): Shock (5), Bolt (5).',
    ])
  })
  it('unreadable lines are quoted, three at most', () => {
    const d = parseArenaDecklist(`${SIXTY}\nfoo\nbar\nbaz\nqux`)
    const p = decklistProblems(d, 'Standard')
    expect(p[0]).toBe('Line 13 isn’t a card line: “foo”. Lines look like “4 Card Name (SET) 123”.')
    expect(p[3]).toBe('1 more lines couldn’t be read.')
  })
  it('Brawl: a commander, 100 cards (60 for Standard Brawl), one of each, no sideboard', () => {
    const ok = parseArenaDecklist(`Commander\n1 Boss\n\nDeck\n${lines(59, 1)}`)
    expect(decklistProblems(ok, 'Brawl')).toEqual([])
    expect(decklistProblems(ok, 'Competitive Brawl')).toEqual(['The deck has 60 cards with the commander; Competitive Brawl decks have 100.'])
    const bad = parseArenaDecklist(`Deck\n2 Shock\n30 Island\n\nSideboard\n1 Bolt`)
    expect(decklistProblems(bad, 'Brawl')).toEqual([
      'Brawl decks need a Commander section with your commander.',
      'The deck has 32 cards with the commander; Brawl decks have 100 (60 for Standard Brawl).',
      'Brawl decks have no sideboard: take out the Sideboard section.',
      'Brawl decks run one copy of each card except basic lands: Shock.',
    ])
  })
  it('says each format’s size rule', () => {
    expect(decklistSizeRule('Historic')).toMatch(/^At least 60 cards, a sideboard of up to 15/)
    expect(decklistSizeRule('Brawl')).toMatch(/60 for Standard Brawl/)
  })
})

describe('a saved decklist', () => {
  it('keeps the counts, the commander and a summary line', () => {
    const d = makeDecklist('you', parseArenaDecklist(`About\nName Burn\n\n${SIXTY}\n\nSideboard\n2 Abrade`), 'Standard', '2026-11-01T00:00:00.000Z')
    expect(d).toMatchObject({ playerId: 'you', format: 'Standard', main: 60, side: 2, deckName: 'Burn', submittedAt: '2026-11-01T00:00:00.000Z' })
    expect(decklistSummary(d)).toBe('Burn · 60 + 2')
    const b = makeDecklist('you', parseArenaDecklist(`Commander\n1 Boss\n1 Friend\n\nDeck\n${lines(98, 1)}`), 'Brawl', '2026-11-01T00:00:00.000Z')
    expect(b.commander).toBe('Boss & Friend')
    expect(decklistSummary(b)).toBe('Commander: Boss & Friend · 100 cards')
  })
  it('strips control characters and caps the text', () => {
    const d = makeDecklist('you', parseArenaDecklist(`About\nName Bu\u0007rn\n\nDeck\n${lines(900, 1)}`), 'Standard', '2026-11-01T00:00:00.000Z')
    expect(d.deckName).toBe('Burn')
    expect(d.text.length).toBeLessThanOrEqual(MAX_DECKLIST_TEXT)
  })
})

describe('who reads and changes decklists', () => {
  const l = (over: Partial<LadderSettings> = {}): LadderSettings => ({
    id: 'l', name: 'L', season: 'S', description: '', format: 'Standard', phases: [{ format: 'Pioneer', from: '2026-11-15T00:00:00Z' }], bestOf: 3, access: 'open',
    scoring: 'elo', maxPlayers: 32, startsAt: '2026-11-01T00:00:00Z', endsAt: '2026-11-29T00:00:00Z', joinBy: '2026-11-03T00:00:00Z', status: 'active', locked: false,
    ownerId: 'owner', ownerName: 'Owner', mods: ['mod'], minRank: null, maxPerOpponentWeek: 0, latePenaltyPct: 5, requireLog: false, requireDecklist: true, ...over,
  })
  const at = (iso: string) => Date.parse(iso)
  it('the list is for the first format until play starts, then the format being played', () => {
    expect(decklistFormatAt(l(), at('2026-11-02T00:00:00Z'))).toBe('Standard')
    expect(decklistFormatAt(l(), at('2026-11-16T00:00:00Z'))).toBe('Pioneer')
    // Not started yet (waiting for Start season), though a phase date has passed.
    expect(decklistFormatAt(l({ joinBy: '2026-11-29T00:00:00Z' }), at('2026-11-16T00:00:00Z'))).toBe('Standard')
  })
  it('the organizer, mods and admins read every list; players only when lists are public', () => {
    expect(mayReadDecklists(l(), 'owner', false)).toBe(true)
    expect(mayReadDecklists(l(), 'mod', false)).toBe(true)
    expect(mayReadDecklists(l(), 'player', true)).toBe(true)
    expect(mayReadDecklists(l(), 'player', false)).toBe(false)
    expect(mayReadDecklists(l({ decklistsPublic: true }), 'player', false)).toBe(true)
  })
  it('a list can be sent any time in season, but replaced only before play starts or for a new phase’s format', () => {
    const mine = { format: 'Standard' }
    expect(mayChangeDecklist(l(), null, at('2026-11-10T00:00:00Z'))).toBe(true)
    expect(mayChangeDecklist(l(), mine, at('2026-11-02T00:00:00Z'))).toBe(true)
    expect(mayChangeDecklist(l(), mine, at('2026-11-10T00:00:00Z'))).toBe(false)
    expect(mayChangeDecklist(l(), mine, at('2026-11-16T00:00:00Z'))).toBe(true)
    expect(mayChangeDecklist(l(), null, at('2026-11-30T00:00:00Z'))).toBe(false)
    expect(mayChangeDecklist(l({ status: 'ended' }), null, at('2026-11-10T00:00:00Z'))).toBe(false)
  })
})

describe('hostile pastes', () => {
  it('a very long line is unreadable without being matched, and comes back at once', () => {
    const t0 = performance.now()
    const d = parseArenaDecklist(`Deck\n4 Shock\n1 ${' '.repeat(60_000)}x\ndeck${':'.repeat(60_000)}x\n${' :'.repeat(30_000)}`)
    expect(performance.now() - t0).toBeLessThan(500)
    expect(d.deck).toEqual([{ count: 4, name: 'Shock' }])
    expect(d.unreadable.map((u) => u.line)).toEqual([3, 4, 5])
  })
  it('headers still take trailing colons and spaces', () => {
    expect(parseArenaDecklist('Deck: \n4 Shock\nSideboard::\n1 Bolt').sideboard).toEqual([{ count: 1, name: 'Bolt' }])
  })
  it('a paste over the size cap is a problem, not something cut short', () => {
    expect(decklistTextProblem('x'.repeat(MAX_DECKLIST_TEXT))).toBe('')
    expect(decklistTextProblem('x'.repeat(MAX_DECKLIST_TEXT + 1))).toBe('This list is too long: 12,001 characters, and a decklist takes up to 12,000.')
  })
})
