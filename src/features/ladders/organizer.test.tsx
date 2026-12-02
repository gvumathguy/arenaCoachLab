import { fireEvent, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { DAY_MS, NOW_MS } from '../../core/clock'
import { FIXTURE_LADDERS } from '../../core/fixtures'
import { ladderResult, manualStart } from '../../core/ladders/rules'
import type { LadderRecord } from '../../core/models'
import { createFakeServices } from '../../core/services/appServices'
import { localInput } from '../../core/ladders/form'
import { InMemoryLadderService, LadderError, YOU_ID } from '../../core/services/ladderService'
import { renderApp } from '../../test/renderApp'

afterEach(() => { vi.restoreAllMocks(); localStorage.clear() })

const iso = (ms: number) => new Date(ms).toISOString()
const LIST = `Deck\n${Array.from({ length: 10 }, (_, i) => `4 Card ${i + 1}`).join('\n')}\n20 Mountain`
/** The app on its fake services, with these ladders instead of the demo ones. */
function withLadders(data: LadderRecord[]) {
  const services = createFakeServices({ stepMs: 0, delayMs: 0 })
  services.ladders = new InMemoryLadderService(data, { confirmDelayMs: 0 })
  return services
}
const friday = (over: Partial<LadderRecord> = {}): LadderRecord => ({ ...structuredClone(FIXTURE_LADDERS[0]), ...over })
const office = (over: Partial<LadderRecord> = {}): LadderRecord => ({ ...structuredClone(FIXTURE_LADDERS[1]), ...over })
async function openCreate() {
  await userEvent.click(await screen.findByRole('button', { name: 'Create ladder' }))
  return screen.getByRole('dialog', { name: 'Create a ladder' })
}
const confirmIn = async (title: string | RegExp, action: string) => {
  const dlg = await screen.findByRole('dialog', { name: title })
  await userEvent.click(within(dlg).getByRole('button', { name: action }))
}

describe('create a ladder: every live setting', () => {
  it('opens with the live defaults', async () => {
    renderApp('/app/ladders')
    const dlg = await openCreate()
    expect(within(dlg).getByLabelText('Matches')).toHaveValue('3')
    expect(within(dlg).getByLabelText('Who can join')).toHaveValue('open')
    expect(within(dlg).getByLabelText('Ranking')).toHaveValue('elo')
    expect(within(dlg).getByLabelText('Season length')).toHaveValue('4')
    expect(within(dlg).getByLabelText('Most players')).toHaveValue('32')
    expect(within(dlg).getByLabelText('Lowest rank to join')).toHaveValue('')
    expect(within(dlg).getByLabelText('Same opponent a week')).toHaveValue('0')
    expect(within(dlg).getByLabelText(/^Late entry penalty/)).toHaveValue('5')
    expect(within(dlg).getByLabelText(/^Matches must come from the Arena log/)).toBeChecked()
    expect(within(dlg).getByLabelText(/^Decklist required to enter/)).not.toBeChecked()
    expect(within(dlg).queryByLabelText(/^Players see each other’s decklists/)).not.toBeInTheDocument()
    expect(within(dlg).getByLabelText('Season starts')).toHaveValue('manual')
    expect(within(dlg).getByText('Players join until you press Start season; matches count from then.')).toBeInTheDocument()
  })
  it('a plain ladder waits for Start season, with you on it, and says to share it', async () => {
    const { services } = renderApp('/app/ladders')
    const dlg = await openCreate()
    await userEvent.type(within(dlg).getByLabelText('Name'), 'Lunch league')
    await userEvent.click(within(dlg).getByRole('button', { name: 'Create' }))
    expect(await screen.findByRole('heading', { level: 1, name: 'Lunch league' })).toBeInTheDocument()
    expect(await screen.findByText('Ladder created. Share it so players can join.')).toBeInTheDocument()
    const made = services.ladders.list().find((l) => l.name === 'Lunch league')!
    expect(made).toMatchObject({ bestOf: 3, requireLog: true, maxPlayers: 32, latePenaltyPct: 5 })
    expect(manualStart(made)).toBe(true)
    expect(Date.parse(made.endsAt) - Date.parse(made.startsAt)).toBe(28 * DAY_MS)
    expect(made.players.map((p) => p.id)).toEqual([YOU_ID])
    expect(screen.getByRole('button', { name: 'Start season' })).toBeInTheDocument()
  })
  it('saves the description, later formats, season, size, rank, weekly limit, late penalty, log and decklist rules', async () => {
    const { services } = renderApp('/app/ladders')
    const dlg = await openCreate()
    await userEvent.type(within(dlg).getByLabelText('Name'), 'Big league')
    await userEvent.type(within(dlg).getByLabelText('Rules or notes (optional)'), 'Be kind.')
    await userEvent.selectOptions(within(dlg).getByLabelText('Season length'), '8')
    await userEvent.click(within(dlg).getByRole('button', { name: 'Add another format later in the season' }))
    expect(within(dlg).getByLabelText('Format from week 1')).toHaveValue('Standard')
    await userEvent.selectOptions(within(dlg).getByLabelText('Then'), 'Timeless')
    await userEvent.selectOptions(within(dlg).getByLabelText('From week'), 'Week 5')
    await userEvent.selectOptions(within(dlg).getByLabelText('Most players'), '64')
    await userEvent.selectOptions(within(dlg).getByLabelText('Lowest rank to join'), 'Gold')
    await userEvent.selectOptions(within(dlg).getByLabelText('Same opponent a week'), 'At most 2')
    await userEvent.selectOptions(within(dlg).getByLabelText(/^Late entry penalty/), '10% per day late')
    await userEvent.click(within(dlg).getByLabelText(/^Matches must come from the Arena log/))
    await userEvent.click(within(dlg).getByLabelText(/^Decklist required to enter/))
    await userEvent.click(within(dlg).getByLabelText(/^Players see each other’s decklists/))
    await userEvent.click(within(dlg).getByRole('button', { name: 'Create' }))
    expect(await screen.findByText('Ladder created. Send your decklist to play on it.')).toBeInTheDocument()
    const made = services.ladders.list().find((l) => l.name === 'Big league')!
    expect(made).toMatchObject({
      description: 'Be kind.', maxPlayers: 64, minRank: 'Gold', maxPerOpponentWeek: 2, latePenaltyPct: 10, requireLog: false, requireDecklist: true, decklistsPublic: true,
      phases: [{ format: 'Timeless', from: iso(Date.parse(made.startsAt) + 28 * DAY_MS) }],
    })
    expect(Date.parse(made.endsAt) - Date.parse(made.startsAt)).toBe(56 * DAY_MS)
    // With a decklist required, the creator joins with theirs like everyone.
    expect(made.players).toEqual([])
  })
  it('a later format can be removed again', async () => {
    renderApp('/app/ladders')
    const dlg = await openCreate()
    await userEvent.click(within(dlg).getByRole('button', { name: 'Add another format later in the season' }))
    await userEvent.click(within(dlg).getByRole('button', { name: 'Remove this phase' }))
    expect(within(dlg).queryByLabelText('Then')).not.toBeInTheDocument()
    expect(within(dlg).getByLabelText('Format')).toBeInTheDocument()
  })
  it('Wager explains itself: ladder points only, never money', async () => {
    renderApp('/app/ladders')
    const dlg = await openCreate()
    expect(within(dlg).queryByText(/never money/)).not.toBeInTheDocument()
    await userEvent.selectOptions(within(dlg).getByLabelText('Ranking'), 'Wager')
    expect(within(dlg).getByText(/Everyone starts with 1000 ladder points.*never money or anything you can buy\./)).toBeInTheDocument()
  })
  it('“On a date” asks for a start in your own time, tomorrow at 8 PM to begin with', async () => {
    const { services } = renderApp('/app/ladders')
    const dlg = await openCreate()
    await userEvent.type(within(dlg).getByLabelText('Name'), 'Dated')
    await userEvent.selectOptions(within(dlg).getByLabelText('Season starts'), 'On a date')
    const at = within(dlg).getByLabelText('Starts on') as HTMLInputElement
    expect(at.value).toMatch(/T20:00$/)
    await userEvent.click(within(dlg).getByRole('button', { name: 'Create' }))
    await screen.findByRole('heading', { level: 1, name: 'Dated' })
    const made = services.ladders.list().find((l) => l.name === 'Dated')!
    expect(made.joinBy).toBe(new Date(at.value).toISOString())
    expect(manualStart(made)).toBe(false)
  })
})

describe('edit a ladder', () => {
  it('the same form, filled in; saving keeps the start', async () => {
    const { services } = renderApp('/app/ladders/office')
    const before = services.ladders.get('office')!
    await userEvent.click(await screen.findByRole('button', { name: 'Edit ladder' }))
    const dlg = screen.getByRole('dialog', { name: 'Edit ladder' })
    const name = within(dlg).getByLabelText('Name')
    expect(name).toHaveValue('Office Ladder')
    expect(within(dlg).getByLabelText('Format')).toHaveValue('Historic')
    expect(within(dlg).getByLabelText('Most players')).toHaveValue('12')
    await userEvent.clear(name)
    await userEvent.type(name, 'Office League')
    await userEvent.selectOptions(within(dlg).getByLabelText('Season length'), '12')
    await userEvent.selectOptions(within(dlg).getByLabelText('Matches'), 'Best of 3')
    await userEvent.click(within(dlg).getByRole('button', { name: 'Save' }))
    expect(await screen.findByText('Ladder updated.')).toBeInTheDocument()
    expect(screen.getByRole('heading', { level: 1, name: 'Office League' })).toBeInTheDocument()
    const after = services.ladders.get('office')!
    expect(after).toMatchObject({ bestOf: 3, startsAt: before.startsAt, endsAt: iso(Date.parse(before.startsAt) + 84 * DAY_MS), maxPlayers: 12, ownerId: YOU_ID })
  })
  it('a name is still required', async () => {
    renderApp('/app/ladders/office')
    await userEvent.click(await screen.findByRole('button', { name: 'Edit ladder' }))
    const dlg = screen.getByRole('dialog', { name: 'Edit ladder' })
    await userEvent.clear(within(dlg).getByLabelText('Name'))
    await userEvent.click(within(dlg).getByRole('button', { name: 'Save' }))
    expect(within(dlg).getByRole('alert')).toHaveTextContent('Give the ladder a name.')
  })
})

describe('organizer tools', () => {
  it('players who don’t run the ladder see none of them', async () => {
    renderApp('/app/ladders/friday')
    await screen.findByRole('table', { name: 'Standings' })
    for (const name of ['Edit ladder', 'Start season', 'Pause', 'End season', 'Delete ladder', 'Open to new players']) {
      expect(screen.queryByRole('button', { name })).not.toBeInTheDocument()
    }
    expect(screen.queryByRole('list', { name: 'Players' })).not.toBeInTheDocument()
  })
  it('Start season: says who is locked in, then matches count', async () => {
    const services = withLadders([office({ joinBy: FIXTURE_LADDERS[1].endsAt })])
    renderApp('/app/ladders/office', services)
    await userEvent.click(await screen.findByRole('button', { name: 'Start season' }))
    const dlg = await screen.findByRole('dialog', { name: 'Start the season now?' })
    expect(dlg).toHaveTextContent('Entries close and the 7 players on the ladder are locked in. Matches already played between them since the ladder was made count too.')
    await userEvent.click(within(dlg).getByRole('button', { name: 'Start season' }))
    expect(await screen.findByText('Season started. Matches count now.')).toBeInTheDocument()
    expect(services.ladders.get('office')!.joinBy).toBe(iso(NOW_MS))
    await waitFor(() => expect(screen.queryByRole('button', { name: 'Start season' })).not.toBeInTheDocument())
  })
  it('Start season on an open ladder says new players can still join', async () => {
    renderApp('/app/ladders/office', withLadders([office({ access: 'open', joinBy: FIXTURE_LADDERS[1].endsAt, players: FIXTURE_LADDERS[1].players.slice(0, 1) })]))
    await userEvent.click(await screen.findByRole('button', { name: 'Start season' }))
    expect(await screen.findByRole('dialog', { name: 'Start the season now?' })).toHaveTextContent('Matches start counting for the 1 player on the ladder, and new players can still join.')
  })
  it('Pause and Resume', async () => {
    const { services } = renderApp('/app/ladders/office')
    await userEvent.click(await screen.findByRole('button', { name: 'Pause' }))
    expect(await screen.findByText('Paused.')).toBeInTheDocument()
    expect(services.ladders.get('office')!.status).toBe('paused')
    await userEvent.click(screen.getByRole('button', { name: 'Resume' }))
    expect(await screen.findByText('Running again.')).toBeInTheDocument()
    expect(services.ladders.get('office')!.status).toBe('active')
  })
  it('Lock and unlock entries', async () => {
    const { services } = renderApp('/app/ladders/office')
    const open = await screen.findByRole('button', { name: 'Open to new players' })
    expect(open).toHaveAttribute('aria-pressed', 'false')
    await userEvent.click(open)
    expect(await screen.findByText('Locked. Nobody new can join.')).toBeInTheDocument()
    expect(services.ladders.get('office')!.locked).toBe(true)
    const locked = screen.getByRole('button', { name: 'Locked: no new players' })
    expect(locked).toHaveAttribute('aria-pressed', 'true')
    await userEvent.click(locked)
    expect(await screen.findByText('Unlocked. Players can join again.')).toBeInTheDocument()
  })
  it('the organizer makes a player a mod and takes it back', async () => {
    const { services } = renderApp('/app/ladders/office')
    const players = await screen.findByRole('list', { name: 'Players' })
    const p = services.ladders.get('office')!.players.find((x) => !x.you && x.status === 'active')!
    const row = within(players).getByText(p.name).closest('li')!
    await userEvent.click(within(row).getByRole('button', { name: `Make ${p.name} a mod` }))
    expect(await screen.findByText('Made a mod.')).toBeInTheDocument()
    expect(services.ladders.get('office')!.mods).toEqual([p.id])
    const again = within(screen.getByRole('list', { name: 'Players' })).getByText(p.name).closest('li')!
    expect(within(again).getByText('Mod')).toBeInTheDocument()
    await userEvent.click(within(again).getByRole('button', { name: `Remove ${p.name} as mod` }))
    expect(await screen.findByText('No longer a mod.')).toBeInTheDocument()
    expect(services.ladders.get('office')!.mods).toEqual([])
  })
  it('removing a player asks first; you and the organizer have no Remove', async () => {
    const { services } = renderApp('/app/ladders/office')
    const players = await screen.findByRole('list', { name: 'Players' })
    const p = services.ladders.get('office')!.players.find((x) => !x.you && x.status === 'active')!
    expect(within(players).queryByRole('button', { name: 'Remove LabPlayer#20481 from the ladder' })).not.toBeInTheDocument()
    await userEvent.click(within(players).getByRole('button', { name: `Remove ${p.name} from the ladder` }))
    const dlg = await screen.findByRole('dialog', { name: `Remove ${p.name}?` })
    expect(dlg).toHaveTextContent('Their matches stop counting toward the standings.')
    expect(services.ladders.player('office', p.id)).toBeDefined()
    await userEvent.click(within(dlg).getByRole('button', { name: 'Remove' }))
    expect(await screen.findByText('Removed.')).toBeInTheDocument()
    expect(services.ladders.player('office', p.id)).toBeUndefined()
  })
  it('a mod runs the ladder but can’t pick mods, remove the organizer or delete it', async () => {
    const f = friday({ mods: [YOU_ID] })
    renderApp('/app/ladders/friday', withLadders([f]))
    const players = await screen.findByRole('list', { name: 'Players' })
    expect(screen.getByRole('button', { name: 'Edit ladder' })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Delete ladder' })).not.toBeInTheDocument()
    expect(within(players).queryByRole('button', { name: /a mod$/ })).not.toBeInTheDocument()
    const owner = f.players.find((p) => p.id === f.ownerId)!
    expect(within(players).queryByRole('button', { name: `Remove ${owner.name} from the ladder` })).not.toBeInTheDocument()
    expect(within(within(players).getByText(owner.name).closest('li')!).getByText('Organizer')).toBeInTheDocument()
  })
  it('Delete ladder asks first, then goes back to the list', async () => {
    const { services } = renderApp('/app/ladders/office')
    await userEvent.click(await screen.findByRole('button', { name: 'Delete ladder' }))
    const dlg = await screen.findByRole('dialog', { name: 'Delete Office Ladder?' })
    expect(dlg).toHaveTextContent('The ladder, its standings and every match result are removed for everyone. This can’t be undone.')
    expect(services.ladders.get('office')).toBeDefined()
    await userEvent.click(within(dlg).getByRole('button', { name: 'Delete ladder' }))
    expect(await screen.findByRole('heading', { level: 1, name: 'Ladders' })).toBeInTheDocument()
    expect(services.ladders.get('office')).toBeUndefined()
  })
  it('Cancel leaves everything as it was', async () => {
    const { services } = renderApp('/app/ladders/office')
    await userEvent.click(await screen.findByRole('button', { name: 'Delete ladder' }))
    await userEvent.click(within(await screen.findByRole('dialog', { name: 'Delete Office Ladder?' })).getByRole('button', { name: 'Cancel' }))
    expect(services.ladders.get('office')).toBeDefined()
  })
  it('End season asks first, freezes the standings and opens the results', async () => {
    const { services } = renderApp('/app/ladders/office')
    await userEvent.click(await screen.findByRole('button', { name: 'End season' }))
    const dlg = await screen.findByRole('dialog', { name: 'End the season?' })
    expect(dlg).toHaveTextContent('The standings freeze and no more results can be added.')
    await userEvent.click(within(dlg).getByRole('button', { name: 'End season' }))
    expect(await screen.findByRole('heading', { level: 2, name: 'Final standings' })).toBeInTheDocument()
    expect(services.ladders.get('office')!.status).toBe('ended')
  })
  it('a finished ladder shows its winner and results link, and its organizer can still delete it', async () => {
    const services = withLadders([office({ status: 'ended' })])
    renderApp('/app/ladders/office', services)
    const l = services.ladders.get('office')!
    expect(await screen.findByText(ladderResult(l, l.players, l.matches, NOW_MS).winnerLine)).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Season results' })).toHaveAttribute('href', '/app/ladders/office/results')
    expect(screen.queryByRole('button', { name: 'Pause' })).not.toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Delete ladder' }))
    await confirmIn('Delete Office Ladder?', 'Delete ladder')
    await waitFor(() => expect(services.ladders.get('office')).toBeUndefined())
  })
})

describe('the ladder’s rules, for everyone on it', () => {
  it('shows the description and the house rules', async () => {
    renderApp('/app/ladders/friday')
    expect(await screen.findByText('Bo3 Standard on Friday nights. Two matches a week against the same player at most.')).toBeInTheDocument()
    const rules = screen.getByRole('list', { name: 'House rules' })
    expect(within(rules).getByText('At most 2 matches against the same opponent a week')).toBeInTheDocument()
    expect(within(rules).getByText('Joining late: after a 24-hour grace period, wins count 5% less for each day late')).toBeInTheDocument()
  })
})

describe('decklists', () => {
  const start = NOW_MS + DAY_MS
  /** Someone else's ladder that needs a decklist; play starts tomorrow. */
  const lists = (over: Partial<LadderRecord> = {}) => friday({
    requireDecklist: true, joinBy: iso(start), phases: [], matches: [],
    players: FIXTURE_LADDERS[0].players.filter((p) => p.id !== YOU_ID), ...over,
  })
  const theirs = (playerId: string) => ({ playerId, text: `About\nName Their Burn\n\n${LIST}\n\nSideboard\n2 Abrade (DMU) 114`, format: 'Standard', main: 60, side: 2, deckName: 'Their Burn', submittedAt: iso(NOW_MS - DAY_MS) })

  it('a ladder without the rule has no Decklists section', async () => {
    renderApp('/app/ladders/office')
    await screen.findByRole('table', { name: 'Standings' })
    expect(screen.queryByRole('heading', { name: 'Decklists' })).not.toBeInTheDocument()
  })
  it('entering needs a list that fits: it is checked as you type, then you are in', async () => {
    const services = withLadders([lists()])
    renderApp('/app/ladders/friday', services)
    expect(await screen.findByText('Players send their decklist when they join.')).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Join ladder' }))
    const dlg = screen.getByRole('dialog', { name: 'Your Standard decklist' })
    expect(dlg).toHaveTextContent('Friday Night League needs a decklist to enter. In Arena, open the deck, press Export (it copies the list), then paste it here.')
    expect(dlg).toHaveTextContent('Only the organizer and the ladder’s mods see your list.')
    const box = within(dlg).getByLabelText('Decklist')
    await userEvent.click(box)
    await userEvent.paste('Deck\n4 Shock\nwhat')
    expect(within(dlg).getByText('4 in the deck · 0 in the sideboard')).toBeInTheDocument()
    const problems = within(dlg).getByRole('list', { name: 'Problems with this list' })
    expect(within(problems).getByText('The deck has 4 cards; Standard decks need at least 60.')).toBeInTheDocument()
    expect(within(problems).getByText(/^Line 3 isn’t a card line: “what”/)).toBeInTheDocument()
    expect(within(dlg).getByRole('button', { name: 'Check and join' })).toBeDisabled()
    await userEvent.clear(box)
    await userEvent.click(box)
    await userEvent.paste(`About\nName Ember Rush\n\n${LIST}`)
    expect(within(dlg).getByText('The deck’s shape fits Standard.')).toBeInTheDocument()
    await userEvent.click(within(dlg).getByRole('button', { name: 'Check and join' }))
    expect(await screen.findByText(/^You’re on the ladder\./)).toBeInTheDocument()
    expect(services.ladders.player('friday', YOU_ID)?.status).toBe('active')
    expect(await screen.findByText('Standard · Ember Rush · 60 + 0')).toBeInTheDocument()
    expect(screen.getByText('Required to enter · only the organizer and mods see them')).toBeInTheDocument()
    // A player sees only their own list.
    expect(screen.getAllByRole('button', { name: /^View / })).toHaveLength(1)
  })
  it('an approve-entry ladder asks to join with the list', async () => {
    const services = withLadders([lists({ access: 'approve' })])
    renderApp('/app/ladders/friday', services)
    await userEvent.click(await screen.findByRole('button', { name: 'Ask to join' }))
    const dlg = screen.getByRole('dialog', { name: 'Your Standard decklist' })
    await userEvent.click(within(dlg).getByLabelText('Decklist'))
    await userEvent.paste(LIST)
    await userEvent.click(within(dlg).getByRole('button', { name: 'Check and ask to join' }))
    expect(await screen.findByText(/^Request sent to the organizer\./)).toBeInTheDocument()
    expect(services.ladders.player('friday', YOU_ID)?.status).toBe('pending')
  })
  it('your list opens grouped by section, and can be replaced until play starts', async () => {
    const mine = { ...theirs(YOU_ID), deckName: 'Ember Rush', text: `About\nName Ember Rush\n\n${LIST}\n\nSideboard\n2 Abrade (DMU) 114` }
    const services = withLadders([lists({ players: FIXTURE_LADDERS[0].players, decklists: [mine] })])
    renderApp('/app/ladders/friday', services)
    await userEvent.click(await screen.findByRole('button', { name: 'View your decklist' }))
    const view = screen.getByRole('dialog', { name: 'LabPlayer#20481’s decklist' })
    expect(within(view).getByRole('heading', { name: 'Deck (60)' })).toBeInTheDocument()
    expect(within(view).getByRole('heading', { name: 'Sideboard (2)' })).toBeInTheDocument()
    expect(within(view).getByText('Abrade')).toBeInTheDocument()
    expect(within(view).getByRole('button', { name: 'Copy for Arena' })).toBeInTheDocument()
    await userEvent.click(within(view).getByRole('button', { name: 'Close decklist' }))
    await userEvent.click(screen.getByRole('button', { name: 'Update' }))
    const dlg = screen.getByRole('dialog', { name: 'Update your Standard decklist' })
    const box = within(dlg).getByLabelText('Decklist') as HTMLTextAreaElement
    expect(box.value).toContain('Name Ember Rush')
    await userEvent.clear(box)
    await userEvent.click(box)
    await userEvent.paste(`About\nName Burn Two\n\n${LIST}`)
    await userEvent.click(within(dlg).getByRole('button', { name: 'Check and save' }))
    expect(await screen.findByText(/^Decklist saved\./)).toBeInTheDocument()
    expect(services.ladders.decklists('friday')[0].deckName).toBe('Burn Two')
  })
  it('once play has started your list is locked in: View, no Update', async () => {
    const services = withLadders([lists({ joinBy: iso(NOW_MS - DAY_MS), players: FIXTURE_LADDERS[0].players, decklists: [theirs(YOU_ID)] })])
    renderApp('/app/ladders/friday', services)
    expect(await screen.findByRole('button', { name: 'View your decklist' })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Update' })).not.toBeInTheDocument()
  })
  it('a player who hasn’t sent one is told to', async () => {
    renderApp('/app/ladders/friday', withLadders([lists({ players: FIXTURE_LADDERS[0].players })]))
    expect(await screen.findByText('You haven’t sent a decklist yet')).toBeInTheDocument()
    expect(screen.getByText('Send your Standard list to play on this ladder.')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Send decklist' })).toBeInTheDocument()
  })
  it('whoever runs the ladder sees every player’s list and how many were sent', async () => {
    const f = lists({ ownerId: YOU_ID, players: FIXTURE_LADDERS[0].players })
    const other = f.players.find((p) => p.id !== YOU_ID)!
    renderApp('/app/ladders/friday', withLadders([{ ...f, decklists: [theirs(other.id)] }]))
    expect(await screen.findByText(`1 of ${f.players.length} players sent one · Arena export format`)).toBeInTheDocument()
    const all = screen.getByRole('list', { name: 'Players’ decklists' })
    expect(within(all).getAllByText('No decklist yet')).toHaveLength(f.players.length - 2)
    await userEvent.click(within(all).getByRole('button', { name: `View ${other.name}’s decklist` }))
    expect(screen.getByRole('dialog', { name: `${other.name}’s decklist` })).toHaveTextContent('Standard · Their Burn · 60 + 2')
  })
  it('with public lists every player sees them all', async () => {
    const f = lists({ decklistsPublic: true, players: FIXTURE_LADDERS[0].players })
    const other = f.players.find((p) => p.id !== YOU_ID)!
    renderApp('/app/ladders/friday', withLadders([{ ...f, decklists: [theirs(other.id)] }]))
    expect(await screen.findByRole('button', { name: `View ${other.name}’s decklist` })).toBeInTheDocument()
  })
  it('a join request shows the asker’s decklist to review, or that there is none', async () => {
    const o = office({ requireDecklist: true })
    renderApp('/app/ladders/office', withLadders([{ ...o, decklists: [theirs('office-req')] }]))
    const requests = await screen.findByRole('list', { name: 'Requests to join' })
    await userEvent.click(within(requests).getByRole('button', { name: 'Decklist' }))
    expect(screen.getByRole('dialog', { name: 'Vantor#5120’s decklist' })).toBeInTheDocument()
  })
})

describe('season results', () => {
  it('a finished season: the winner, the final standings and a preview of the Discord recap', async () => {
    const { services } = renderApp('/app/ladders/summer/results')
    const l = services.ladders.get('summer')!
    const result = ladderResult(l, l.players, l.matches, NOW_MS)
    expect(await screen.findByRole('heading', { level: 1, name: 'Summer Wager Cup' })).toBeInTheDocument()
    const winner = screen.getByRole('region', { name: 'Winner' })
    expect(within(winner).getByText(result.winnerLine)).toBeInTheDocument()
    const rows = within(screen.getByRole('table', { name: 'Final standings' })).getAllByRole('row').slice(1)
    expect(rows).toHaveLength(result.places.length)
    expect(rows[0]).toHaveTextContent(result.places[0].name)
    expect(rows[0]).toHaveTextContent(/ pts$/)
    const post = screen.getByRole('region', { name: 'Discord recap preview' })
    expect(post).toHaveTextContent(`Summer Wager Cup is over. Congratulations to ${result.winners[0].name}!`)
    expect(post).toHaveTextContent('Summer Wager Cup: final results')
    expect(post).toHaveTextContent(`${result.winners[0].name} takes the top spot`)
    expect(post).toHaveTextContent('Final standings')
    expect(post).toHaveTextContent('Wager (ladder points only)')
    expect(post).toHaveTextContent('Arena Coach ladders · arenacoach.io')
    expect(post.textContent).not.toMatch(/\*\*/)
    expect(screen.getByText(/Preview only: nothing is posted from here\./)).toBeInTheDocument()
  })
  it('a tie shares first place', async () => {
    const o = office({ status: 'ended', matches: [] })
    const [a, b, c] = o.players.filter((p) => p.status === 'active')
    const m = (id: string, w: string, lo: string) => ({ id, reporterId: w, opponentId: lo, winnerId: w, score: '1-0', status: 'confirmed' as const, reportedAt: iso(NOW_MS - DAY_MS) })
    renderApp('/app/ladders/office/results', withLadders([{ ...o, matches: [m('1', a.id, c.id), m('2', b.id, c.id)] }]))
    expect(await screen.findByRole('region', { name: 'Tied for first' })).toHaveTextContent(`${a.name} and ${b.name} tied · 1–0 · 3 pts`)
    const rows = within(screen.getByRole('table', { name: 'Final standings' })).getAllByRole('row').slice(1)
    expect(rows.slice(0, 3).map((r) => r.querySelector('td')!.textContent)).toEqual(['1', '1', '3'])
  })
  it('no games: no winner, and the live app would post nothing', async () => {
    renderApp('/app/ladders/office/results', withLadders([office({ status: 'ended', matches: [] })]))
    expect(await screen.findByRole('region', { name: 'No winner' })).toHaveTextContent('No games were played in this ladder.')
    expect(screen.getByText(/The live app posts no recap when no match counted\./)).toBeInTheDocument()
  })
  it('a season still running has no results page yet', async () => {
    renderApp('/app/ladders/office/results')
    expect(await screen.findByRole('table', { name: 'Standings' })).toBeInTheDocument()
    expect(screen.queryByRole('table', { name: 'Final standings' })).not.toBeInTheDocument()
  })
})

describe('review fixes', () => {
  it('Delete ladder that is refused stays on the page and says why', async () => {
    const { services } = renderApp('/app/ladders/office')
    vi.spyOn(services.ladders, 'deleteLadder').mockRejectedValue(new LadderError('Only the organizer or an admin can do that.'))
    await userEvent.click(await screen.findByRole('button', { name: 'Delete ladder' }))
    await confirmIn('Delete Office Ladder?', 'Delete ladder')
    expect(await screen.findByText('Only the organizer or an admin can do that.')).toBeInTheDocument()
    expect(screen.getByRole('heading', { level: 1, name: 'Office Ladder' })).toBeInTheDocument()
  })
  it('“On a date” in the past is refused in the sheet, and the picker is limited to the season', async () => {
    const { services } = renderApp('/app/ladders')
    const dlg = await openCreate()
    await userEvent.type(within(dlg).getByLabelText('Name'), 'Dated')
    await userEvent.selectOptions(within(dlg).getByLabelText('Season starts'), 'On a date')
    const at = within(dlg).getByLabelText('Starts on') as HTMLInputElement
    expect(at.min).toBe(localInput(NOW_MS))
    expect(at.max).toBe(localInput(NOW_MS + 28 * DAY_MS - 60_000))
    fireEvent.change(at, { target: { value: localInput(NOW_MS - DAY_MS) } })
    await userEvent.click(within(dlg).getByRole('button', { name: 'Create' }))
    expect(within(dlg).getByRole('alert')).toHaveTextContent('The season can’t start in the past. Pick a later date.')
    fireEvent.change(at, { target: { value: '' } })
    await userEvent.click(within(dlg).getByRole('button', { name: 'Create' }))
    expect(within(dlg).getByRole('alert')).toHaveTextContent('Pick the date and time the season starts.')
    expect(services.ladders.list().some((l) => l.name === 'Dated')).toBe(false)
  })
  it('changing the ranking of a season under way asks first; Save anyway goes ahead', async () => {
    const { services } = renderApp('/app/ladders/office')
    await userEvent.click(await screen.findByRole('button', { name: 'Edit ladder' }))
    const dlg = screen.getByRole('dialog', { name: 'Edit ladder' })
    await userEvent.selectOptions(within(dlg).getByLabelText('Ranking'), 'Elo')
    await userEvent.click(within(dlg).getByRole('button', { name: 'Save' }))
    expect(within(dlg).getByRole('alert')).toHaveTextContent('The ranking changes from Points to Elo: every player’s standing is worked out again from the matches so far.')
    expect(services.ladders.get('office')!.scoring).toBe('points')
    await userEvent.click(within(dlg).getByRole('button', { name: 'Save anyway' }))
    expect(await screen.findByText('Ladder updated.')).toBeInTheDocument()
    expect(services.ladders.get('office')!.scoring).toBe('elo')
  })
  it('changing the form again after the warning asks again', async () => {
    renderApp('/app/ladders/office')
    await userEvent.click(await screen.findByRole('button', { name: 'Edit ladder' }))
    const dlg = screen.getByRole('dialog', { name: 'Edit ladder' })
    await userEvent.selectOptions(within(dlg).getByLabelText('Ranking'), 'Elo')
    await userEvent.click(within(dlg).getByRole('button', { name: 'Save' }))
    await userEvent.selectOptions(within(dlg).getByLabelText('Ranking'), 'Wager')
    expect(within(dlg).queryByRole('button', { name: 'Save anyway' })).not.toBeInTheDocument()
    expect(within(dlg).getByRole('button', { name: 'Save' })).toBeInTheDocument()
  })
  it('fewer places than players is refused in the edit sheet', async () => {
    const services = withLadders([office({ maxPlayers: 32 })])
    await services.ladders.addPlayer('office', 'Extra One')
    await services.ladders.addPlayer('office', 'Extra Two')
    renderApp('/app/ladders/office', services)
    await userEvent.click(await screen.findByRole('button', { name: 'Edit ladder' }))
    const dlg = screen.getByRole('dialog', { name: 'Edit ladder' })
    await userEvent.selectOptions(within(dlg).getByLabelText('Most players'), '8')
    await userEvent.click(within(dlg).getByRole('button', { name: 'Save' }))
    expect(await within(dlg).findByRole('alert')).toHaveTextContent('This ladder already has 9 players.')
  })
  it('a pasted decklist over the size cap is called out, not cut short', async () => {
    const lists = friday({ requireDecklist: true, joinBy: iso(NOW_MS + DAY_MS), phases: [], matches: [] })
    renderApp('/app/ladders/friday', withLadders([lists]))
    await userEvent.click(await screen.findByRole('button', { name: 'Send decklist' }))
    const dlg = screen.getByRole('dialog', { name: 'Your Standard decklist' })
    const box = within(dlg).getByLabelText('Decklist') as HTMLTextAreaElement
    const long = `${LIST}\n${Array.from({ length: 700 }, (_, i) => `1 Filler Card Number ${i}`).join('\n')}`
    fireEvent.change(box, { target: { value: long } })
    expect(box.value).toHaveLength(long.length)
    expect(within(dlg).getByRole('list', { name: 'Problems with this list' })).toHaveTextContent(/^This list is too long: /)
    expect(within(dlg).getByRole('button', { name: 'Check and save' })).toBeDisabled()
  })
})
