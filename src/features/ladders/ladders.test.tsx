import { screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it } from 'vitest'
import { createFakeServices } from '../../core/services/appServices'
import { InMemoryLadderService } from '../../core/services/ladderService'
import { FIXTURE_LADDERS } from '../../core/fixtures'
import { renderApp } from '../../test/renderApp'
import { matchLabel } from './parts/matchLabel'

afterEach(() => localStorage.clear())

describe('join requests', () => {
  it('the organizer approves a request: the player joins the standings', async () => {
    const { services } = renderApp('/app/ladders/office')
    const requests = await screen.findByRole('list', { name: 'Requests to join' })
    expect(within(requests).getByText('Vantor#5120')).toBeInTheDocument()
    await userEvent.click(within(requests).getByRole('button', { name: 'Approve' }))
    expect(await screen.findByText('Added to the ladder.')).toBeInTheDocument()
    expect(screen.queryByRole('list', { name: 'Requests to join' })).not.toBeInTheDocument()
    expect(within(screen.getByRole('table', { name: 'Standings' })).getByRole('link', { name: 'Vantor#5120' })).toBeInTheDocument()
    expect(services.ladders.player('office', 'office-req')?.status).toBe('active')
  })
  it('the organizer declines a request: the player is gone', async () => {
    const { services } = renderApp('/app/ladders/office')
    const requests = await screen.findByRole('list', { name: 'Requests to join' })
    await userEvent.click(within(requests).getByRole('button', { name: 'Decline' }))
    expect(await screen.findByText('Declined.')).toBeInTheDocument()
    expect(screen.queryByRole('list', { name: 'Requests to join' })).not.toBeInTheDocument()
    expect(screen.queryByRole('link', { name: 'Vantor#5120' })).not.toBeInTheDocument()
    expect(services.ladders.player('office', 'office-req')).toBeUndefined()
  })
  it('players who don’t run the ladder don’t see requests', async () => {
    const services = createFakeServices({ stepMs: 0, delayMs: 0 })
    // Friday's organizer is someone else; give it a request too.
    const friday = structuredClone(FIXTURE_LADDERS[0])
    friday.players.push({ id: 'req', name: 'Asker#1', status: 'pending', joinedAt: friday.startsAt, deckName: '—', colors: [] })
    services.ladders = new InMemoryLadderService([friday], { confirmDelayMs: 0 })
    renderApp(`/app/ladders/${friday.id}`, services)
    expect(await screen.findByRole('table', { name: 'Standings' })).toBeInTheDocument()
    expect(screen.queryByRole('list', { name: 'Requests to join' })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Approve' })).not.toBeInTheDocument()
  })
})

describe('create ladder', () => {
  it('an Organizer creates a ladder with its format, matches, access and ranking', async () => {
    const { services } = renderApp('/app/ladders')
    await userEvent.click(await screen.findByRole('button', { name: 'Create ladder' }))
    const dlg = screen.getByRole('dialog', { name: 'Create a ladder' })
    await userEvent.type(within(dlg).getByLabelText('Name'), 'Lunch league')
    await userEvent.selectOptions(within(dlg).getByLabelText('Format'), 'Pioneer')
    await userEvent.selectOptions(within(dlg).getByLabelText('Matches'), 'Best of 3')
    await userEvent.selectOptions(within(dlg).getByLabelText('Who can join'), 'You approve')
    await userEvent.selectOptions(within(dlg).getByLabelText('Ranking'), 'Wager')
    await userEvent.click(within(dlg).getByRole('button', { name: 'Create' }))
    expect(await screen.findByRole('heading', { level: 1, name: 'Lunch league' })).toBeInTheDocument()
    const made = services.ladders.list().find((l) => l.name === 'Lunch league')!
    expect(made).toMatchObject({ format: 'Pioneer', bestOf: 3, access: 'approve', scoring: 'wager' })
  })
  it('a name is required', async () => {
    renderApp('/app/ladders')
    await userEvent.click(await screen.findByRole('button', { name: 'Create ladder' }))
    const dlg = screen.getByRole('dialog', { name: 'Create a ladder' })
    await userEvent.click(within(dlg).getByRole('button', { name: 'Create' }))
    expect(within(dlg).getByRole('alert')).toHaveTextContent('Give the ladder a name.')
  })
  it('the running limit is said in the sheet', async () => {
    const { services } = renderApp('/app/ladders')
    await services.ladders.create({ name: 'Second' })
    await userEvent.click(await screen.findByRole('button', { name: 'Create ladder' }))
    const dlg = screen.getByRole('dialog', { name: 'Create a ladder' })
    await userEvent.type(within(dlg).getByLabelText('Name'), 'Third')
    await userEvent.click(within(dlg).getByRole('button', { name: 'Create' }))
    expect(within(dlg).getByRole('alert')).toHaveTextContent(/You can run 2 ladders at once/)
  })
  it('without the Organizer role there is no Create ladder', async () => {
    const services = createFakeServices({ stepMs: 0, delayMs: 0 })
    services.ladders = new InMemoryLadderService(FIXTURE_LADDERS, { confirmDelayMs: 0, organizer: false })
    renderApp('/app/ladders', services)
    expect(await screen.findByRole('list', { name: 'Ladders' })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Create ladder' })).not.toBeInTheDocument()
  })
})

describe('your matches labels', () => {
  const base = { id: 'm', reporterId: 'you', opponentId: 'sam', winnerId: 'you', score: '1-0', reportedAt: '2026-11-01T00:00:00Z' } as const
  const name = (id: string) => (id === 'sam' ? 'Sam' : id)
  it('says why a match counts or not', () => {
    expect(matchLabel({ ...base, status: 'pending' }, new Set(), name)).toBe('Waiting for Sam')
    expect(matchLabel({ ...base, reporterId: 'sam', opponentId: 'you', status: 'pending' }, new Set(), name)).toBe('Waiting for you')
    expect(matchLabel({ ...base, status: 'pending', arenaMatchId: 'a1' }, new Set(), name)).toBe('From the Arena log')
    expect(matchLabel({ ...base, status: 'disputed' }, new Set(), name)).toBe('Disputed: not counted')
    expect(matchLabel({ ...base, status: 'confirmed' }, new Set(['m']), name)).toBe('Over the weekly limit: not counted')
    expect(matchLabel({ ...base, status: 'confirmed', editedBy: 'mod' }, new Set(), name)).toBe('Corrected by a mod')
    expect(matchLabel({ ...base, status: 'confirmed' }, new Set(), name)).toBe('')
  })
})
