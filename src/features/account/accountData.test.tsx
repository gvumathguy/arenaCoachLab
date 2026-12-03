import { act, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { createFakeServices, type AppServices } from '../../core/services/appServices'
import { BackendAuthService } from '../../core/services/backend/backendAuthService'
import { CloudDeckRepository } from '../../core/services/backend/cloudDeckRepository'
import { FakeAuthGateway, MemoryPlayerCloud } from '../../core/services/backend/fakes'
import { InMemoryCardService } from '../../core/services/cardService'
import { InMemoryDeckRepository, PLAYER_DATA_KEY, SwitchableDeckRepository } from '../../core/services/deckRepository'
import { InMemoryLogSource } from '../../core/services/logSource'
import { LogSyncService } from '../../core/services/logSyncService'
import { renderApp } from '../../test/renderApp'

/** The app's services as with `CONFIG.backend` on, on the in-memory backend. */
function backendServices() {
  const fake = createFakeServices({ stepMs: 0, delayMs: 0 })
  const gateway = new FakeAuthGateway()
  const cloud = new MemoryPlayerCloud()
  const auth = new BackendAuthService(Promise.resolve(gateway))
  const player = new CloudDeckRepository({ cloud: Promise.resolve(cloud), auth, cards: new InMemoryCardService() })
  const decks = new SwitchableDeckRepository(fake.decks as InMemoryDeckRepository, player)
  const services: AppServices = { ...fake, auth, decks }
  return { services, auth, gateway, cloud, player, decks }
}

const GAME = { id: 'old-1', matchId: 'old-1', deckId: 'd1', playedAt: '2026-11-01T00:00:00.000Z', won: true, opponentColors: [], turns: 5 }
function leaveLegacy() {
  localStorage.setItem(PLAYER_DATA_KEY, JSON.stringify({ decks: [{ id: 'd1', name: 'Old Deck', format: 'Standard', colors: [], cards: [], source: 'arena' }], matches: [GAME, { ...GAME, id: 'old-2', matchId: 'old-2' }], ranks: [] }))
  localStorage.setItem('acl-synced-from', JSON.stringify({ id: 'WIZ123', tag: 'Player#12345', logs: 1, at: '2026-11-01T00:00:00.000Z' }))
}

describe('account data notices (backend on)', () => {
  it('offers the games this browser held before accounts, naming the Arena player and the count, and saves them only on Yes', async () => {
    leaveLegacy()
    const { services, auth, cloud, player } = backendServices()
    renderApp('/app', services)
    await act(async () => { await auth.createAccount('a@example.com', 'secret-one'); await player.whenIdle() })
    const notice = await screen.findByRole('region', { name: 'Games in this browser' })
    expect(notice).toHaveTextContent('This browser holds 2 games synced as Player#12345 before you had an account. Add them to your account?')
    expect(cloud.log).toEqual([])
    await userEvent.click(screen.getByRole('button', { name: 'Add them to my account' }))
    await act(async () => { await player.whenIdle() })
    expect(cloud.paths(auth.user()!.uid, 'arenaMatches')).toHaveLength(2)
    expect(screen.queryByRole('region', { name: 'Games in this browser' })).toBeNull()
  })

  it('“No, leave them” uploads nothing and the question does not come back', async () => {
    leaveLegacy()
    const { services, auth, cloud, player } = backendServices()
    renderApp('/app', services)
    await act(async () => { await auth.createAccount('a@example.com', 'secret-one'); await player.whenIdle() })
    await userEvent.click(await screen.findByRole('button', { name: 'No, leave them' }))
    expect(screen.queryByRole('region', { name: 'Games in this browser' })).toBeNull()
    expect(cloud.log).toEqual([])
  })

  it('says when the account can’t be reached and reads it again on Try again', async () => {
    const { services, auth, cloud, player } = backendServices()
    cloud.failNextRead = true
    renderApp('/app', services)
    await act(async () => { await auth.createAccount('a@example.com', 'secret-one'); await player.whenIdle() })
    expect(await screen.findByRole('alert')).toHaveTextContent('Reading your account took too long. Check your connection and try again.')
    await userEvent.click(screen.getByRole('button', { name: 'Try again' }))
    await act(async () => { await player.whenIdle() })
    expect(screen.queryByRole('alert')).toBeNull()
    expect(player.cloud().state).toBe('ready')
  })

  it('shows no notice with the backend off', () => {
    leaveLegacy()
    renderApp('/app')
    expect(screen.queryByRole('region', { name: 'Games in this browser' })).toBeNull()
  })
})

describe('Sync with the backend on', () => {
  it('does not read the log while nobody is signed in, and says to sign in', async () => {
    const { auth, player } = backendServices()
    const source = new InMemoryLogSource([{ name: 'Player.log', text: readFileSync(join(__dirname, '../../core/log/fixtures/player_full.log'), 'utf8') }])
    let reads = 0
    const read = source.read.bind(source)
    source.read = (o) => { reads++; return read(o) }
    const sync = new LogSyncService(source, new InMemoryCardService(), player, { minStepMs: 0, canSync: player.canSync })
    expect(await sync.sync()).toEqual({ added: 0 })
    expect([reads, sync.problem, sync.problemDetail]).toEqual([0, 'failed', 'sign in to your account first'])
    await auth.createAccount('a@example.com', 'secret-one')
    await player.whenIdle()
    await sync.sync()
    expect(reads).toBe(1)
    expect(sync.problem).toBeNull()
  })
})

describe('account screen (backend on)', () => {
  it('a password reset says the same thing for any address, in the live app’s words (the sign-in screen in front of the app)', async () => {
    const { services } = backendServices()
    renderApp('/app/account', services)
    await userEvent.click(await screen.findByRole('button', { name: 'Forgot password?' }))
    await userEvent.type(screen.getByLabelText('Email'), 'nobody@example.com')
    await userEvent.click(screen.getByRole('button', { name: 'Send reset link' }))
    expect(await screen.findByText('Check nobody@example.com for a link to reset your password.')).toBeInTheDocument()
    expect(screen.queryByText(/Not in the Lab/)).toBeNull()
  })
})

describe('Settings › Reset data (backend on)', () => {
  it('says the delete covers the whole account, the old app’s games included', async () => {
    const { services, auth, player, cloud, decks } = backendServices()
    await auth.createAccount('a@example.com', 'secret-one')
    await player.whenIdle()
    cloud.seed(auth.user()!.uid, { matches: [{ matchId: 'm1', result: 'win', gameWins: 1, gameLosses: 0, endedAt: '2026-11-01T00:00:00.000Z' }] })
    player.retryCloud()
    await player.whenIdle()
    decks.setSource('player')
    renderApp('/app/settings', services)
    expect(await screen.findByText('Deletes every deck and game synced to your account, on every device, including what the old Arena Coach app synced. Your account stays. This can’t be undone.')).toBeInTheDocument()
  })
})
