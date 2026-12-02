import { act, render, screen, waitFor, within } from '@testing-library/react'
import { StrictMode } from 'react'
import { MemoryRouter } from 'react-router'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import { DAY_MS, NOW_MS } from '../../core/clock'
import type { LadderEntry, LadderMatch, LadderRecord, MatchResult } from '../../core/models'
import { createFakeServices, ServicesProvider } from '../../core/services/appServices'
import { InMemoryLadderService, YOU_ID, type LadderServiceOptions } from '../../core/services/ladderService'
import { AppRoutes } from '../../routes'
import { renderApp } from '../../test/renderApp'
import { safe, when, whenZone } from './parts/memberShared'

// The player side of a ladder: join and leave, adding results (by hand and
// from the Arena log), confirming, disputes and a mod's corrections.

const H = 3_600_000
const iso = (ms: number) => new Date(ms).toISOString()
const YOU = 'LabPlayer#20481'

const you = (over: Partial<LadderEntry> = {}): LadderEntry => ({ id: YOU_ID, name: YOU, status: 'active', joinedAt: iso(NOW_MS - 10 * DAY_MS), deckName: 'Ember Rush', colors: ['R'], you: true, ...over })
const rook: LadderEntry = { id: 'rook', name: 'Rookwater#4411', arenaName: 'Rookwater', status: 'active', joinedAt: iso(NOW_MS - 10 * DAY_MS), deckName: 'Green Stompy', colors: ['G'] }
const ivy: LadderEntry = { id: 'ivy', name: 'Ivystone#2040', arenaName: 'Ivystone', status: 'active', joinedAt: iso(NOW_MS - 10 * DAY_MS), deckName: 'White Weenie', colors: ['W'] }

function ladder(over: Partial<LadderRecord> = {}): LadderRecord {
  return {
    id: 'cup', name: 'Test Cup', season: 'Season 1', description: '', format: 'Standard', phases: [], bestOf: 3, access: 'open', scoring: 'elo', maxPlayers: 8,
    startsAt: iso(NOW_MS - 10 * DAY_MS), endsAt: iso(NOW_MS + 20 * DAY_MS), joinBy: null, status: 'active', locked: false, ownerId: 'rook', ownerName: 'Rookwater', mods: [],
    minRank: null, maxPerOpponentWeek: 0, latePenaltyPct: 5, requireLog: false, players: [you(), rook, ivy], matches: [], ...over,
  }
}

const match = (over: Partial<LadderMatch> & { id: string }): LadderMatch => ({ reporterId: 'rook', opponentId: YOU_ID, winnerId: 'rook', score: '2-1', status: 'pending', reportedAt: iso(NOW_MS - 3 * H), ...over })

/** One game of your Arena log: a Direct Challenge against Rookwater unless told otherwise. */
function game(over: Partial<MatchResult> & { id: string }): MatchResult {
  return {
    deckId: 'd-log', playedAt: iso(NOW_MS - 5 * H), won: true, opponentColors: [], turns: 8, matchId: over.id, bo: 'Bo3',
    opponentName: 'Rookwater#4411', eventId: 'DirectGame', format: 'Standard', eventName: 'Direct Challenge (Standard) · Bo3', ...over,
  }
}
const bo3 = (matchId: string, results: boolean[], over: Partial<MatchResult> = {}) =>
  results.map((won, i) => game({ id: `${matchId}-g${i + 1}`, matchId, gameNo: (i + 1) as 1 | 2 | 3, won, playedAt: iso(NOW_MS - 5 * H + i * 600_000), ...over }))

function open(l: LadderRecord, opts: { games?: MatchResult[]; service?: LadderServiceOptions } = {}) {
  const services = createFakeServices({ stepMs: 0, delayMs: 0 })
  services.ladders = new InMemoryLadderService([l], { confirmDelayMs: 0, ...opts.service })
  if (opts.games) services.decks.addMatches(opts.games)
  const app = renderApp(`/app/ladders/${l.id}`, services)
  const stored = () => services.ladders.get(l.id)!
  return { ...app, services, stored }
}
const status = () => screen.getByRole('status')

describe('joining and leaving', () => {
  it('Join ladder on an open ladder puts you on it', async () => {
    const { stored } = open(ladder({ players: [rook, ivy] }))
    await userEvent.click(await screen.findByRole('button', { name: 'Join ladder' }))
    await waitFor(() => expect(status()).toHaveTextContent('You’re on the ladder.'))
    expect(stored().players.find((p) => p.id === YOU_ID)?.status).toBe('active')
    expect(within(screen.getByRole('table', { name: 'Standings' })).getByRole('link', { name: YOU })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Leave' })).toBeInTheDocument()
  })
  it('Ask to join shows the request as pending, and it can be cancelled', async () => {
    const { stored } = open(ladder({ access: 'approve', players: [rook, ivy] }))
    await userEvent.click(await screen.findByRole('button', { name: 'Ask to join' }))
    await waitFor(() => expect(status()).toHaveTextContent('Request sent to the organizer.'))
    expect(stored().players.find((p) => p.id === YOU_ID)?.status).toBe('pending')
    await userEvent.click(screen.getByRole('button', { name: 'Request pending · Cancel' }))
    const dlg = screen.getByRole('dialog', { name: 'Cancel your request?' })
    expect(dlg).toHaveTextContent('You can ask again later.')
    await userEvent.click(within(dlg).getByRole('button', { name: 'Cancel request' }))
    await waitFor(() => expect(stored().players.some((p) => p.id === YOU_ID)).toBe(false))
    expect(await screen.findByRole('button', { name: 'Ask to join' })).toBeInTheDocument()
  })
  it('Leave asks first, saying your matches stop counting', async () => {
    const { stored } = open(ladder())
    await userEvent.click(await screen.findByRole('button', { name: 'Leave' }))
    const dlg = screen.getByRole('dialog', { name: 'Leave Test Cup?' })
    expect(dlg).toHaveTextContent('Your confirmed matches stop counting toward the standings.')
    await userEvent.click(within(dlg).getByRole('button', { name: 'Cancel' }))
    expect(stored().players.some((p) => p.id === YOU_ID)).toBe(true)
  })
  it('Leave takes you off the ladder', async () => {
    const { stored } = open(ladder())
    await userEvent.click(await screen.findByRole('button', { name: 'Leave' }))
    await userEvent.click(within(screen.getByRole('dialog', { name: 'Leave Test Cup?' })).getByRole('button', { name: 'Leave' }))
    await waitFor(() => expect(stored().players.some((p) => p.id === YOU_ID)).toBe(false))
    expect(await screen.findByRole('button', { name: 'Join ladder' })).toBeInTheDocument()
    expect(status()).toHaveTextContent('You’ve left the ladder.')
  })
  it('says why you can’t join: locked, entries closed, full', async () => {
    const locked = open(ladder({ locked: true, players: [rook, ivy] }))
    expect(await screen.findByRole('button', { name: 'Locked' })).toBeDisabled()
    locked.unmount()
    const closed = open(ladder({ access: 'approve', joinBy: iso(NOW_MS - DAY_MS), players: [rook, ivy] }))
    expect(await screen.findByRole('button', { name: 'Entries closed' })).toBeDisabled()
    closed.unmount()
    open(ladder({ maxPlayers: 2, players: [rook, ivy] }))
    expect(await screen.findByRole('button', { name: 'Ladder full' })).toBeDisabled()
  })
  it('joining late warns first with what it costs (Elo and Points)', async () => {
    // Play started 3.5 days ago: 3 days late after the 24-hour grace... (whole days from play start).
    const { stored } = open(ladder({ joinBy: iso(NOW_MS - 3.5 * DAY_MS), players: [rook, ivy] }))
    await userEvent.click(await screen.findByRole('button', { name: 'Join ladder' }))
    const dlg = screen.getByRole('dialog', { name: 'You’d join 3 days late' })
    expect(dlg).toHaveTextContent('have their wins count 5% less for each day late')
    expect(dlg).toHaveTextContent('every win you get on this ladder counts 15% less than everyone else’s')
    await userEvent.click(within(dlg).getByRole('button', { name: 'Not now' }))
    expect(stored().players.some((p) => p.id === YOU_ID)).toBe(false)
    await userEvent.click(screen.getByRole('button', { name: 'Join ladder' }))
    await userEvent.click(within(screen.getByRole('dialog', { name: 'You’d join 3 days late' })).getByRole('button', { name: 'Join with 15% less' }))
    await waitFor(() => expect(stored().players.find((p) => p.id === YOU_ID)?.latePct).toBe(15))
  })
  it('joining a Wager ladder late says how many points you start with', async () => {
    open(ladder({ scoring: 'wager', joinBy: iso(NOW_MS - 3.5 * DAY_MS), players: [rook, ivy] }))
    await userEvent.click(await screen.findByRole('button', { name: 'Join ladder' }))
    const dlg = screen.getByRole('dialog', { name: 'You’d join 3 days late' })
    expect(dlg).toHaveTextContent('you start with 850 points instead of 1000 (15% fewer)')
    expect(within(dlg).getByRole('button', { name: 'Join with 15% fewer points' })).toBeInTheDocument()
  })
  it('a minimum rank you don’t have is refused in the live app’s words', async () => {
    const { services, stored } = open(ladder({ minRank: 'Mythic', players: [rook, ivy] }))
    vi.spyOn(services.decks, 'ranks').mockReturnValue([{ ladder: 'Constructed', tier: 'Gold', level: 2 }])
    await userEvent.click(await screen.findByRole('button', { name: 'Join ladder' }))
    await waitFor(() => expect(status()).toHaveTextContent('This ladder needs Mythic rank or higher. Sync after a ranked game to update your rank.'))
    expect(stored().players.some((p) => p.id === YOU_ID)).toBe(false)
  })
})

describe('adding a result by hand', () => {
  async function sheet() {
    await userEvent.click(await screen.findByRole('button', { name: 'Add a match result' }))
    return screen.getByRole('dialog', { name: 'Add a match result' })
  }
  it('best of 3: the score is yours to pick, and 2–1 is what a new result starts on', async () => {
    const { stored } = open(ladder(), { service: { confirmDelayMs: 60_000 } })
    const dlg = await sheet()
    expect(within(dlg).getByRole('button', { name: 'Add result' })).toBeDisabled()
    await userEvent.selectOptions(within(dlg).getByLabelText('Opponent'), 'rook')
    expect(within(dlg).getByRole('radio', { name: '2–1' })).toBeChecked()
    expect(dlg).toHaveTextContent('Your opponent confirms it before it counts.')
    await userEvent.click(within(dlg).getByRole('button', { name: 'Add result' }))
    await waitFor(() => expect(stored().matches).toHaveLength(1))
    expect(stored().matches[0]).toMatchObject({ reporterId: YOU_ID, opponentId: 'rook', winnerId: YOU_ID, score: '2-1', status: 'pending' })
    expect(status()).toHaveTextContent('Result added. It counts once your opponent confirms.')
  })
  it('best of 3: a 2–0 loss is recorded as one', async () => {
    const { stored } = open(ladder())
    const dlg = await sheet()
    await userEvent.selectOptions(within(dlg).getByLabelText('Opponent'), 'ivy')
    await userEvent.click(within(dlg).getByRole('radio', { name: 'I lost' }))
    await userEvent.click(within(dlg).getByRole('radio', { name: '2–0' }))
    await userEvent.click(within(dlg).getByRole('button', { name: 'Add result' }))
    await waitFor(() => expect(stored().matches).toHaveLength(1))
    expect(stored().matches[0]).toMatchObject({ opponentId: 'ivy', winnerId: 'ivy', score: '2-0' })
  })
  it('best of 1 has no score to pick', async () => {
    const { stored } = open(ladder({ bestOf: 1 }))
    const dlg = await sheet()
    await userEvent.selectOptions(within(dlg).getByLabelText('Opponent'), 'rook')
    expect(within(dlg).queryByRole('radio', { name: '2–1' })).not.toBeInTheDocument()
    await userEvent.click(within(dlg).getByRole('button', { name: 'Add result' }))
    await waitFor(() => expect(stored().matches[0]?.score).toBe('1-0'))
  })
  it('the weekly limit blocks it before you send', async () => {
    const played = match({ id: 'm1', reporterId: YOU_ID, opponentId: 'rook', winnerId: YOU_ID, status: 'confirmed', reportedAt: iso(NOW_MS - DAY_MS) })
    open(ladder({ maxPerOpponentWeek: 1, matches: [played] }))
    const dlg = await sheet()
    await userEvent.selectOptions(within(dlg).getByLabelText('Opponent'), 'rook')
    expect(dlg).toHaveTextContent('You’ve played this opponent 1 time this week, the ladder’s limit.')
    expect(within(dlg).getByRole('button', { name: 'Add result' })).toBeDisabled()
  })
  it('a ladder that needs the Arena log has no by-hand entry', async () => {
    open(ladder({ requireLog: true }))
    const dlg = await sheet()
    await userEvent.selectOptions(within(dlg).getByLabelText('Opponent'), 'rook')
    expect(dlg).toHaveTextContent('No synced Direct Challenge against them this season.')
    expect(dlg).toHaveTextContent('Pick the match from your Arena log (this ladder requires it).')
    expect(within(dlg).queryByRole('radio', { name: 'I won' })).not.toBeInTheDocument()
    expect(within(dlg).getByRole('button', { name: 'Add result' })).toBeDisabled()
  })
  it('not offered when the ladder is paused', async () => {
    open(ladder({ status: 'paused' }))
    expect(await screen.findByRole('button', { name: 'Add a match result' })).toBeDisabled()
  })
})

describe('results from your Arena log', () => {
  it('a Direct Challenge against a ladder player reports itself after a sync', async () => {
    const { services, stored } = open(ladder(), { service: { confirmDelayMs: 60_000 } })
    await screen.findByRole('heading', { name: 'Matches' })
    expect(stored().matches).toHaveLength(0)
    // A sync brings the match in.
    act(() => services.decks.addMatches(bo3('am-1', [true, false, true])))
    await waitFor(() => expect(stored().matches).toHaveLength(1))
    expect(stored().matches[0]).toMatchObject({ reporterId: YOU_ID, opponentId: 'rook', winnerId: YOU_ID, score: '2-1', arenaMatchId: 'am-1', status: 'pending' })
    expect(stored().matches[0].playedAt).toBeDefined()
    const row = await screen.findByRole('button', { name: new RegExp(`${YOU} beat Rookwater#4411`) })
    expect(row).toHaveTextContent('Counted from the Arena log')
    expect(row).toHaveTextContent('Games 2–1')
    // Once only, however often the page repaints.
    act(() => services.decks.addMatches([game({ id: 'other', opponentName: 'Nobody#1' })]))
    expect(stored().matches).toHaveLength(1)
  })
  it('one that could not be added stays under "Found in your Arena log", to add or to pick', async () => {
    const l = ladder()
    const services = createFakeServices({ stepMs: 0, delayMs: 0 })
    const svc = new InMemoryLadderService([l], { confirmDelayMs: 0 })
    services.ladders = svc
    services.decks.addMatches(bo3('am-2', [false, true, false]))
    const report = vi.spyOn(svc, 'reportMatch').mockRejectedValueOnce(new Error('offline'))
    renderApp('/app/ladders/cup', services)
    const found = await screen.findByRole('list', { name: 'Found in your Arena log' })
    expect(found).toHaveTextContent('Lost 1–2 vs Rookwater#4411')
    expect(svc.get('cup')!.matches).toHaveLength(0)
    // It can be picked in the Add a match result sheet…
    await userEvent.click(screen.getByRole('button', { name: 'Add a match result' }))
    const dlg = screen.getByRole('dialog', { name: 'Add a match result' })
    await userEvent.selectOptions(within(dlg).getByLabelText('Opponent'), 'rook')
    const pick = within(dlg).getByRole('radio', { name: /Lost 1–2 vs Rookwater/ })
    await userEvent.click(pick)
    expect(within(dlg).queryByRole('radio', { name: 'I won' })).not.toBeInTheDocument()
    await userEvent.click(within(dlg).getByRole('button', { name: 'Add result' }))
    await waitFor(() => expect(svc.get('cup')!.matches).toHaveLength(1))
    expect(svc.get('cup')!.matches[0]).toMatchObject({ winnerId: 'rook', score: '2-1', arenaMatchId: 'am-2' })
    expect(report).toHaveBeenCalledTimes(2)
    expect(screen.queryByRole('list', { name: 'Found in your Arena log' })).not.toBeInTheDocument()
  })
  it('"Add result" on a found match adds it', async () => {
    const services = createFakeServices({ stepMs: 0, delayMs: 0 })
    const svc = new InMemoryLadderService([ladder()], { confirmDelayMs: 0 })
    services.ladders = svc
    services.decks.addMatches(bo3('am-3', [true, true]))
    vi.spyOn(svc, 'reportMatch').mockRejectedValueOnce(new Error('offline'))
    renderApp('/app/ladders/cup', services)
    const found = await screen.findByRole('list', { name: 'Found in your Arena log' })
    await userEvent.click(within(found).getByRole('button', { name: 'Add result' }))
    await waitFor(() => expect(svc.get('cup')!.matches[0]).toMatchObject({ winnerId: YOU_ID, score: '2-0', arenaMatchId: 'am-3' }))
    expect(status()).toHaveTextContent('Result added. It closes as soon as Rookwater#4411’s log confirms it.')
  })
  it('a log match that doesn’t fit is listed in the sheet with why, and can’t be picked', async () => {
    // One game against a best-of-3 ladder.
    open(ladder(), { games: [game({ id: 'one', bo: 'Bo1' })] })
    await userEvent.click(await screen.findByRole('button', { name: 'Add a match result' }))
    const dlg = screen.getByRole('dialog', { name: 'Add a match result' })
    await userEvent.selectOptions(within(dlg).getByLabelText('Opponent'), 'rook')
    const unfit = within(dlg).getByRole('radio', { name: /Won 1–0 vs Rookwater/ })
    expect(unfit).toBeDisabled()
    expect(dlg).toHaveTextContent('not a best-of-3 result')
  })
  it('a result against you that your own log shows the same way is confirmed without a tap', async () => {
    const theirs = match({ id: 'p1', arenaMatchId: 'am-4', winnerId: 'rook', score: '2-0' })
    const { stored } = open(ladder({ matches: [theirs] }), { games: bo3('am-4', [false, false]) })
    await waitFor(() => expect(stored().matches[0].status).toBe('confirmed'))
    expect(screen.queryByRole('list', { name: 'Confirm your results' })).not.toBeInTheDocument()
  })
  it('…but not when your log shows the other result', async () => {
    const theirs = match({ id: 'p1', arenaMatchId: 'am-5', winnerId: 'rook', score: '2-0' })
    const { stored } = open(ladder({ matches: [theirs] }), { games: bo3('am-5', [true, true]) })
    expect(await screen.findByRole('list', { name: 'Confirm your results' })).toBeInTheDocument()
    expect(stored().matches[0].status).toBe('pending')
  })
  it('a result added mid-match is taken back and added again once your log shows the end', async () => {
    // Added after game 1 (you were ahead); the finished log says you lost 1–2.
    const early = match({ id: 'r1', reporterId: YOU_ID, opponentId: 'rook', winnerId: YOU_ID, score: '2-0', status: 'confirmed', arenaMatchId: 'am-6' })
    const { stored } = open(ladder({ matches: [early] }), { games: bo3('am-6', [true, false, false]) })
    await waitFor(() => expect(stored().matches[0]).toMatchObject({ winnerId: 'rook', score: '2-1', arenaMatchId: 'am-6' }))
    expect(stored().matches).toHaveLength(1)
    expect(stored().matches[0].id).not.toBe('r1')
  })
  it('a result a mod corrected stands, whatever your log says', async () => {
    const fixed = match({ id: 'r1', reporterId: YOU_ID, opponentId: 'rook', winnerId: YOU_ID, score: '2-0', status: 'confirmed', arenaMatchId: 'am-7', editedBy: 'rook' })
    const { stored } = open(ladder({ matches: [fixed] }), { games: bo3('am-7', [false, false]) })
    await screen.findByRole('heading', { name: 'Matches' })
    expect(stored().matches[0]).toMatchObject({ id: 'r1', winnerId: YOU_ID })
  })
  it('lists log matches that were not added, each with why (hover and popout)', async () => {
    const queue = game({ id: 'q1', bo: 'Bo1', eventId: 'Ladder', eventName: 'Ranked Standard' })
    const { stored } = open(ladder(), { games: [queue] })
    const list = await screen.findByRole('list', { name: 'From your Arena log, not added' })
    const row = within(list).getByRole('button', { name: /You beat Rookwater#4411/ })
    expect(row).toHaveTextContent('Not a Direct Challenge: not added')
    expect(row).toHaveAttribute('title', expect.stringContaining('Doesn’t count: Ladder matches are played as a Direct Challenge'))
    expect(stored().matches).toHaveLength(0)
    await userEvent.click(row)
    const dlg = screen.getByRole('dialog', { name: 'You beat Rookwater#4411' })
    expect(within(dlg).getByRole('heading', { name: 'Doesn’t count' })).toBeInTheDocument()
    expect(dlg).toHaveTextContent('This one came from a regular queue, so it doesn’t count even though you were paired with Rookwater#4411.')
    expect(dlg).toHaveTextContent('From your Arena log · Standard · games 1–0')
  })
})

describe('results against you', () => {
  it('Confirm makes it count', async () => {
    const { stored } = open(ladder({ matches: [match({ id: 'p1' })] }))
    const list = await screen.findByRole('list', { name: 'Confirm your results' })
    expect(list).toHaveTextContent('Rookwater#4411 beat LabPlayer#20481 2–1')
    await userEvent.click(within(list).getByRole('button', { name: 'Confirm' }))
    await waitFor(() => expect(status()).toHaveTextContent('Confirmed. The standings are updated.'))
    expect(stored().matches[0].status).toBe('confirmed')
    expect(screen.queryByRole('list', { name: 'Confirm your results' })).not.toBeInTheDocument()
  })
  it('Different result: what you enter disputes it, and both entries show under "Results to sort out"', async () => {
    const { stored } = open(ladder({ matches: [match({ id: 'p1' })] }))
    await userEvent.click(within(await screen.findByRole('list', { name: 'Confirm your results' })).getByRole('button', { name: 'Different result' }))
    const dlg = screen.getByRole('dialog', { name: 'Enter your result' })
    expect(dlg).toHaveTextContent('If both of you enter the same result it counts.')
    await userEvent.click(within(dlg).getByRole('radio', { name: YOU }))
    await userEvent.click(within(dlg).getByRole('radio', { name: '2–0' }))
    await userEvent.click(within(dlg).getByRole('button', { name: 'Save' }))
    await waitFor(() => expect(status()).toHaveTextContent('Saved. Your results differ, so it won’t count until you agree or a mod settles it.'))
    expect(stored().matches[0]).toMatchObject({ status: 'disputed', claimWinnerId: YOU_ID, claimScore: '2-0' })
    const sort = await screen.findByRole('list', { name: 'Results to sort out' })
    expect(sort).toHaveTextContent('Rookwater#4411 says Rookwater#4411 beat LabPlayer#20481 2–1 · LabPlayer#20481 says LabPlayer#20481 beat Rookwater#4411 2–0')
  })
  it('entering the same result as theirs settles it', async () => {
    const { stored } = open(ladder({ matches: [match({ id: 'p1' })] }))
    await userEvent.click(within(await screen.findByRole('list', { name: 'Confirm your results' })).getByRole('button', { name: 'Different result' }))
    const dlg = screen.getByRole('dialog', { name: 'Enter your result' })
    await userEvent.click(within(dlg).getByRole('radio', { name: 'Rookwater#4411' }))
    await userEvent.click(within(dlg).getByRole('radio', { name: '2–1' }))
    await userEvent.click(within(dlg).getByRole('button', { name: 'Save' }))
    await waitFor(() => expect(status()).toHaveTextContent('You both agree. The result counts.'))
    expect(stored().matches[0].status).toBe('confirmed')
  })
  const disputed = () => match({ id: 'd1', reporterId: YOU_ID, opponentId: 'rook', winnerId: YOU_ID, score: '2-0', status: 'disputed', claimWinnerId: 'rook', claimScore: '2-1' })
  it('Agree with theirs takes their result', async () => {
    const { stored } = open(ladder({ matches: [disputed()] }))
    await userEvent.click(within(await screen.findByRole('list', { name: 'Results to sort out' })).getByRole('button', { name: 'Agree with theirs' }))
    await waitFor(() => expect(status()).toHaveTextContent('You both agree. The result counts.'))
    expect(stored().matches[0]).toMatchObject({ status: 'confirmed', winnerId: 'rook', score: '2-1' })
  })
  it('Change mine opens your own entry', async () => {
    open(ladder({ matches: [disputed()] }))
    await userEvent.click(within(await screen.findByRole('list', { name: 'Results to sort out' })).getByRole('button', { name: 'Change mine' }))
    const dlg = screen.getByRole('dialog', { name: 'Enter your result' })
    // It starts from what you entered.
    expect(within(dlg).getByRole('radio', { name: YOU })).toBeChecked()
    expect(within(dlg).getByRole('radio', { name: '2–0' })).toBeChecked()
  })
  it('Ask a mod raises it, once', async () => {
    const { stored } = open(ladder({ matches: [disputed()] }))
    const list = await screen.findByRole('list', { name: 'Results to sort out' })
    await userEvent.click(within(list).getByRole('button', { name: 'Ask a mod' }))
    await waitFor(() => expect(status()).toHaveTextContent('Sent to the ladder’s mods. They’ll settle it.'))
    expect(stored().matches[0].escalatedBy).toBe(YOU_ID)
    const after = screen.getByRole('list', { name: 'Results to sort out' })
    expect(after).toHaveTextContent('Raised to the mods by you. They’ll settle it.')
    expect(within(after).queryByRole('button', { name: 'Ask a mod' })).not.toBeInTheDocument()
  })
})

describe('a mod settles and corrects results', () => {
  const others = () => match({ id: 'd2', reporterId: 'rook', opponentId: 'ivy', winnerId: 'rook', score: '2-0', status: 'disputed', claimWinnerId: 'ivy', claimScore: '2-1', escalatedBy: 'ivy' })
  const mine = (matches: LadderMatch[]) => ladder({ ownerId: YOU_ID, ownerName: YOU, matches })
  it('players who don’t run the ladder see no mod controls', async () => {
    open(ladder({ matches: [others(), match({ id: 'c1', status: 'confirmed' })] }))
    await screen.findByRole('heading', { name: 'Matches' })
    expect(screen.queryByRole('list', { name: 'Disputed matches' })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Correct this result' })).not.toBeInTheDocument()
  })
  it('Count one side: the reporter’s', async () => {
    const { stored } = open(mine([others()]))
    const list = await screen.findByRole('list', { name: 'Disputed matches' })
    expect(list).toHaveTextContent('Raised to the mods by Ivystone#2040')
    await userEvent.click(within(list).getByRole('button', { name: 'Count Rookwater#4411’s' }))
    await waitFor(() => expect(status()).toHaveTextContent('Counted.'))
    expect(stored().matches[0]).toMatchObject({ status: 'confirmed', winnerId: 'rook', score: '2-0' })
  })
  it('Count one side: the opponent’s', async () => {
    const { stored } = open(mine([others()]))
    await userEvent.click(within(await screen.findByRole('list', { name: 'Disputed matches' })).getByRole('button', { name: 'Count Ivystone#2040’s' }))
    await waitFor(() => expect(stored().matches[0]).toMatchObject({ status: 'confirmed', winnerId: 'ivy', score: '2-1', editedBy: YOU_ID }))
  })
  it('Throw out removes it', async () => {
    const { stored } = open(mine([others()]))
    await userEvent.click(within(await screen.findByRole('list', { name: 'Disputed matches' })).getByRole('button', { name: 'Throw out' }))
    await waitFor(() => expect(status()).toHaveTextContent('Thrown out.'))
    expect(stored().matches).toHaveLength(0)
  })
  it('Correct: a mod sets who won and the score on any match', async () => {
    const { stored } = open(mine([match({ id: 'c1', reporterId: 'rook', opponentId: 'ivy', winnerId: 'rook', score: '2-0', status: 'confirmed' })]))
    await userEvent.click(await screen.findByRole('button', { name: 'Correct this result' }))
    const dlg = screen.getByRole('dialog', { name: 'Correct this result' })
    expect(within(dlg).getByRole('button', { name: 'Save' })).toBeDisabled()
    await userEvent.click(within(dlg).getByRole('radio', { name: 'Ivystone#2040' }))
    await userEvent.click(within(dlg).getByRole('radio', { name: '2–1' }))
    await userEvent.click(within(dlg).getByRole('button', { name: 'Save' }))
    await waitFor(() => expect(status()).toHaveTextContent('Result corrected. The standings are updated.'))
    expect(stored().matches[0]).toMatchObject({ winnerId: 'ivy', score: '2-1', status: 'confirmed', editedBy: YOU_ID })
    expect(await screen.findByRole('button', { name: /Ivystone#2040 beat Rookwater#4411/ })).toHaveTextContent('Corrected by a mod')
  })
  it('Correct: Remove match', async () => {
    const { stored } = open(mine([match({ id: 'c1', reporterId: 'rook', opponentId: 'ivy', status: 'confirmed' })]))
    await userEvent.click(await screen.findByRole('button', { name: 'Correct this result' }))
    await userEvent.click(within(screen.getByRole('dialog', { name: 'Correct this result' })).getByRole('button', { name: 'Remove match' }))
    await waitFor(() => expect(status()).toHaveTextContent('Match removed.'))
    expect(stored().matches).toHaveLength(0)
  })
})

describe('the matches list says why each match counts', () => {
  it('on hover and in its popout; a hand-entered one has no write-up', async () => {
    open(ladder({ matches: [match({ id: 'c1', reporterId: 'rook', opponentId: 'ivy', winnerId: 'ivy', score: '2-1', status: 'confirmed' }), match({ id: 'p1', reporterId: 'ivy', opponentId: 'rook', winnerId: 'ivy', score: '2-0' })] }))
    const confirmed = await screen.findByRole('button', { name: /Ivystone#2040 beat Rookwater#4411.*Confirmed/ })
    expect(confirmed).toHaveAttribute('title', 'Counts: Both players agree on this result, so it counts toward the standings.')
    const waiting = screen.getByRole('button', { name: /Waiting for Rookwater#4411: not counted yet/ })
    expect(waiting).toHaveAttribute('title', expect.stringContaining('Not counted yet: Ivystone#2040 entered this result by hand'))
    await userEvent.click(confirmed)
    const dlg = screen.getByRole('dialog', { name: 'Ivystone#2040 beat Rookwater#4411 2–1' })
    expect(within(dlg).getByRole('heading', { name: 'Counts toward the standings' })).toBeInTheDocument()
    expect(dlg).toHaveTextContent('This result was entered by hand, so there’s no game-by-game rundown.')
  })
  it('a match from your own Arena log shows its games', async () => {
    const mineFromLog = match({ id: 'r1', reporterId: YOU_ID, opponentId: 'rook', winnerId: YOU_ID, score: '2-1', status: 'confirmed', arenaMatchId: 'am-8' })
    open(ladder({ matches: [mineFromLog] }), { games: bo3('am-8', [true, false, true], { onPlay: true }) })
    await userEvent.click(await screen.findByRole('button', { name: new RegExp(`${YOU} beat Rookwater#4411`) }))
    const dlg = screen.getByRole('dialog', { name: `${YOU} beat Rookwater#4411 2–1` })
    expect(dlg).toHaveTextContent('From your Arena log')
    const games = within(dlg).getByRole('list', { name: 'Game by game' })
    expect(within(games).getAllByRole('listitem')).toHaveLength(3)
    expect(games).toHaveTextContent('Game 2: Lost on the play')
  })
  it('a former player’s name reads "Former player", and names are cleaned before they show', async () => {
    const dirty: LadderEntry = { ...ivy, name: 'Ivy\u0007stone#2040' }
    open(ladder({ players: [you(), rook, dirty], matches: [match({ id: 'g1', reporterId: 'gone', opponentId: 'ivy', winnerId: 'ivy', status: 'confirmed' })] }))
    const row = await screen.findByRole('button', { name: /Ivystone#2040 beat Former player/ })
    expect(row).toHaveTextContent('Not counted: Former player left the ladder')
  })
})

describe('review fixes: the automatic steps are guarded', () => {
  const settle = () => act(async () => { await new Promise((r) => setTimeout(r, 20)) })
  it('a paused ladder: a result your log disagrees with is not taken back (it could not be added again)', async () => {
    const early = match({ id: 'r1', reporterId: YOU_ID, opponentId: 'rook', winnerId: YOU_ID, score: '2-0', status: 'confirmed', arenaMatchId: 'am-p' })
    const { stored } = open(ladder({ status: 'paused', matches: [early] }), { games: bo3('am-p', [true, false, false]) })
    await screen.findByRole('heading', { name: 'Matches' })
    await settle()
    expect(stored().matches.map((m) => m.id)).toEqual(['r1'])
  })
  it('a paused ladder adds nothing from the log; a locked one still does; an ended one does nothing', async () => {
    const paused = open(ladder({ status: 'paused' }), { games: bo3('am-a', [true, true]) })
    await screen.findByRole('heading', { name: 'Matches' })
    await settle()
    expect(paused.stored().matches).toHaveLength(0)
    paused.unmount()
    const locked = open(ladder({ locked: true }), { games: bo3('am-b', [true, true]) })
    await waitFor(() => expect(locked.stored().matches).toHaveLength(1))
    locked.unmount()
    const theirs = match({ id: 'p1', arenaMatchId: 'am-c', winnerId: 'rook', score: '2-0' })
    const ended = open(ladder({ status: 'ended', matches: [theirs] }), { games: [...bo3('am-c', [false, false]), ...bo3('am-d', [true, true])] })
    await screen.findByRole('heading', { name: 'Matches' })
    await settle()
    expect(ended.stored().matches).toHaveLength(1)
    expect(ended.stored().matches[0].status).toBe('pending')
  })
  it('only a result you added yourself is taken back: a mod’s log never deletes the other player’s report', async () => {
    const theirs = match({ id: 'r2', reporterId: 'rook', opponentId: YOU_ID, winnerId: 'rook', score: '2-0', status: 'confirmed', arenaMatchId: 'am-m' })
    const { stored } = open(ladder({ ownerId: YOU_ID, ownerName: YOU, matches: [theirs] }), { games: bo3('am-m', [true, true]) })
    await screen.findByRole('heading', { name: 'Matches' })
    await settle()
    expect(stored().matches.map((m) => m.id)).toEqual(['r2'])
  })
  it('both logs must agree on the score too before a result confirms itself', async () => {
    const theirs = match({ id: 'p1', arenaMatchId: 'am-s', winnerId: 'rook', score: '2-0' })
    const { stored } = open(ladder({ matches: [theirs] }), { games: bo3('am-s', [false, true, false]) })
    expect(await screen.findByRole('list', { name: 'Confirm your results' })).toBeInTheDocument()
    await settle()
    expect(stored().matches[0].status).toBe('pending')
  })
  it('nothing is added twice under StrictMode or on repaints', async () => {
    const services = createFakeServices({ stepMs: 0, delayMs: 0 })
    const svc = new InMemoryLadderService([ladder()], { confirmDelayMs: 0 })
    services.ladders = svc
    services.decks.addMatches(bo3('am-x', [true, true]))
    const report = vi.spyOn(svc, 'reportMatch')
    render(
      <StrictMode>
        <ServicesProvider services={services}>
          <MemoryRouter initialEntries={['/app/ladders/cup']}><AppRoutes /></MemoryRouter>
        </ServicesProvider>
      </StrictMode>,
    )
    await waitFor(() => expect(svc.get('cup')!.matches).toHaveLength(1))
    act(() => services.decks.addMatches([game({ id: 'noise', opponentName: 'Nobody#1' })]))
    await settle()
    expect(svc.get('cup')!.matches).toHaveLength(1)
    expect(report).toHaveBeenCalledTimes(1)
  })
  it('a match won on a concession at 1–1 is added as 2–1, for either side', async () => {
    const won = open(ladder(), { games: bo3('am-w', [true, false], { matchOutcome: 'win' }) })
    await waitFor(() => expect(won.stored().matches[0]).toMatchObject({ winnerId: YOU_ID, score: '2-1' }))
    won.unmount()
    const lost = open(ladder(), { games: bo3('am-l', [true, false], { matchOutcome: 'loss' }) })
    await waitFor(() => expect(lost.stored().matches[0]).toMatchObject({ winnerId: 'rook', score: '2-1' }))
  })
})

describe('review fixes: two ladder players on one Arena name', () => {
  const ben1: LadderEntry = { ...rook, id: 'ben1', name: 'Ben#111', arenaName: 'Ben' }
  const ben2: LadderEntry = { ...rook, id: 'ben2', name: 'Ben#222', arenaName: 'Ben' }
  it('the log’s full name with its tag picks the right one', async () => {
    const { stored } = open(ladder({ players: [you(), ben1, ben2] }), { games: bo3('am-t', [true, true], { opponentName: 'Ben#222' }) })
    await waitFor(() => expect(stored().matches).toHaveLength(1))
    expect(stored().matches[0].opponentId).toBe('ben2')
  })
  it('when the log can’t say which, it is not added by itself: you pick the opponent', async () => {
    const { stored } = open(ladder({ players: [you(), ben1, ben2] }), { games: bo3('am-u', [true, true], { opponentName: 'Ben' }) })
    const found = await screen.findByRole('list', { name: 'Found in your Arena log' })
    expect(within(found).getAllByRole('listitem')).toHaveLength(1)
    expect(found).toHaveTextContent('Won 2–0 vs Ben')
    expect(found).toHaveTextContent('Two players on this ladder go by this Arena name.')
    expect(stored().matches).toHaveLength(0)
    expect(within(found).getByRole('button', { name: 'Add result' })).toBeDisabled()
    await userEvent.selectOptions(within(found).getByLabelText('Which opponent?'), 'ben2')
    await userEvent.click(within(found).getByRole('button', { name: 'Add result' }))
    await waitFor(() => expect(stored().matches).toHaveLength(1))
    expect(stored().matches[0]).toMatchObject({ opponentId: 'ben2', arenaMatchId: 'am-u' })
  })
})

describe('review fixes: smaller things', () => {
  it('someone still waiting for approval sees nothing to confirm or sort out, and nothing confirms itself', async () => {
    const theirs = match({ id: 'p1', arenaMatchId: 'am-n', winnerId: 'rook', score: '2-0' })
    const dispute = match({ id: 'd1', reporterId: YOU_ID, opponentId: 'rook', winnerId: YOU_ID, score: '2-0', status: 'disputed', claimWinnerId: 'rook', claimScore: '2-1' })
    const { stored } = open(ladder({ access: 'approve', players: [you({ status: 'pending' }), rook, ivy], matches: [theirs, dispute] }), { games: bo3('am-n', [false, false]) })
    await screen.findByRole('heading', { name: 'Matches' })
    await act(async () => { await new Promise((r) => setTimeout(r, 20)) })
    expect(screen.queryByRole('list', { name: 'Confirm your results' })).not.toBeInTheDocument()
    expect(screen.queryByRole('list', { name: 'Results to sort out' })).not.toBeInTheDocument()
    expect(stored().matches[0].status).toBe('pending')
  })
  it('Enter your result starts with no winner picked, and Save waits for one', async () => {
    open(ladder({ matches: [match({ id: 'p1' })] }))
    await userEvent.click(within(await screen.findByRole('list', { name: 'Confirm your results' })).getByRole('button', { name: 'Different result' }))
    const dlg = screen.getByRole('dialog', { name: 'Enter your result' })
    expect(within(dlg).getByRole('radio', { name: YOU })).not.toBeChecked()
    expect(within(dlg).getByRole('radio', { name: 'Rookwater#4411' })).not.toBeChecked()
    expect(within(dlg).getByRole('button', { name: 'Save' })).toBeDisabled()
    await userEvent.click(within(dlg).getByRole('radio', { name: YOU }))
    expect(within(dlg).getByRole('button', { name: 'Save' })).toBeEnabled()
  })
  it('names lose text-direction overrides before they show', () => {
    expect(safe('Ro‮ok⁦wa⁩ter')).toBe('Rookwater')
  })
  it('the season start in the late-join warning names its time zone', () => {
    expect(whenZone(NOW_MS)).not.toBe(when(NOW_MS))
    expect(whenZone(NOW_MS).startsWith(when(NOW_MS))).toBe(true)
  })
})
