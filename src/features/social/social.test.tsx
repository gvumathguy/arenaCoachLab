import { cleanup, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'
import { renderApp } from '../../test/renderApp'
import { InMemoryLadderService, YOU_ID } from '../../core/services/ladderService'
import { NOW_MS } from '../../core/clock'
import { LocalReadyService, LocalShareService } from '../../core/services/socialService'
import { FIXTURE_DECKS, FIXTURE_MATCHES } from '../../core/fixtures'

describe('ladders', () => {
  it('creates a ladder, adds players, records results (Elo from the matches) and ends it', async () => {
    const s = new InMemoryLadderService([], { confirmDelayMs: 0, now: () => NOW_MS })
    const id = await s.create({ name: 'Friday Night', season: '' })
    await s.addPlayer(id, 'Sam')
    await expect(s.addPlayer(id, 'sam')).rejects.toThrow(/already/)
    const l = s.get(id)!
    expect(l.season).toBe('Season 1')
    expect(l.players).toHaveLength(2)
    await s.reportMatch(id, { opponentId: l.players[1].id, winnerId: YOU_ID, score: '1-0' })
    expect(s.player(id, YOU_ID)).toMatchObject({ wins: 1, rating: 1516 })
    await s.setStatus(id, 'ended')
    await expect(s.reportMatch(id, { opponentId: l.players[1].id, winnerId: YOU_ID, score: '1-0' })).rejects.toThrow(/isn’t taking results/)
    expect(s.get(id)!.matches).toHaveLength(1)
  })
  it('the Create ladder sheet opens the new ladder', async () => {
    renderApp('/app/ladders')
    await userEvent.click(await screen.findByRole('button', { name: 'Create ladder' }))
    const dlg = screen.getByRole('dialog', { name: 'Create a ladder' })
    await userEvent.type(within(dlg).getByLabelText('Name'), 'Office league')
    await userEvent.click(within(dlg).getByRole('button', { name: 'Create' }))
    expect(await screen.findByRole('heading', { level: 1, name: 'Office league' })).toBeInTheDocument()
    await userEvent.type(screen.getByLabelText('Add a player'), 'Riley')
    await userEvent.click(screen.getByRole('button', { name: 'Add' }))
    expect(screen.getByRole('link', { name: 'Riley' })).toBeInTheDocument()
  })
})

describe('ready to play', () => {
  it('lasts an hour and keeps Brawl to Bo1', () => {
    let now = 0
    const r = new LocalReadyService([], () => now)
    expect(r.set('Brawl', 3, 'x'.repeat(200)).bestOf).toBe(1)
    expect(r.state()?.note).toHaveLength(80)
    now = 3_600_001
    expect(r.state()).toBeNull()
  })
  it('the Ladders page button shows you as ready (it moved off the Dashboard)', async () => {
    renderApp('/app')
    await screen.findByRole('button', { name: /sync/i })
    expect(screen.queryByRole('button', { name: 'Ready to play' })).not.toBeInTheDocument()
    cleanup()
    renderApp('/app/ladders')
    await userEvent.click(await screen.findByRole('button', { name: 'Ready to play' }))
    await userEvent.click(within(screen.getByRole('dialog', { name: 'Ready to play' })).getByRole('button', { name: 'I’m ready' }))
    expect(await screen.findByRole('button', { name: /Ready · Any format/ })).toBeInTheDocument()
  })
})

describe('share my profile', () => {
  it('publishes only what is allowed, stops with the link, and a new link retires the old', () => {
    const s = new LocalShareService()
    s.publish(FIXTURE_DECKS, FIXTURE_MATCHES)
    s.enable()
    const id = s.settings().shareId!
    s.update({ showDecks: false, displayName: 'Ember Fan' })
    s.publish(FIXTURE_DECKS, FIXTURE_MATCHES)
    expect(s.view(id)).toMatchObject({ displayName: 'Ember Fan' })
    expect(s.view(id)?.decks).toBeUndefined()
    expect(s.view(id)?.record?.games).toBe(FIXTURE_MATCHES.length)
    s.resetLink()
    expect(s.view(id)).toBeNull()
    s.stop()
    expect(s.view(s.settings().shareId!)).toBeNull()
  })
  it('the public page shows the shared profile', async () => {
    const first = renderApp('/app/settings')
    await userEvent.click(screen.getByRole('checkbox', { name: /Share my profile/ }))
    const id = first.services.share.settings().shareId!
    first.unmount()
    renderApp(`/app/u/${id}`, first.services)
    expect(await screen.findByRole('heading', { level: 1, name: 'Arena player' })).toBeInTheDocument()
    expect(screen.getByText('Win rate')).toBeInTheDocument()
  })
})

it('typing in the Ready to play note keeps focus (Sheet effect must not re-run each render)', async () => {
  renderApp('/app/ladders')
  await userEvent.click(await screen.findByRole('button', { name: 'Ready to play' }))
  const note = screen.getByLabelText('Note (optional)')
  await userEvent.click(note)
  await userEvent.type(note, 'gg')
  expect(note).toHaveValue('gg')
  expect(note).toHaveFocus()
})
