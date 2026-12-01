import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { fireEvent, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it } from 'vitest'
import { renderApp } from '../../test/renderApp'
import { createFakeServices, type AppServices } from '../../core/services/appServices'
import { InMemoryCardService } from '../../core/services/cardService'
import { InMemoryDeckRepository, PlayerDeckRepository, SwitchableDeckRepository } from '../../core/services/deckRepository'
import { InMemoryLogSource } from '../../core/services/logSource'
import { LogSyncService } from '../../core/services/logSyncService'
import { FIXTURE_DECKS, FIXTURE_MATCHES } from '../../core/fixtures'
import { setRealClock } from '../../core/clock'

const logText = readFileSync(join(__dirname, '../../core/log/fixtures/player_full.log'), 'utf8')

function realServices(files: { name: string; text: string }[] = []): AppServices {
  const base = createFakeServices({ stepMs: 0, delayMs: 0 })
  const decks = new SwitchableDeckRepository(new InMemoryDeckRepository(FIXTURE_DECKS, FIXTURE_MATCHES), new PlayerDeckRepository())
  const logs = new InMemoryLogSource(files)
  const cards = new InMemoryCardService()
  return { ...base, decks, logs, cards, sync: new LogSyncService(logs, cards, decks, { minStepMs: 0 }) }
}

afterEach(() => {
  localStorage.clear()
  setRealClock(false)
})

describe('real Sync on the dashboard', () => {
  it('without a log, Sync explains how to connect one', async () => {
    renderApp('/app', realServices())
    expect(screen.getByText(/Demo games/)).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: /^Sync$/ }))
    expect(await screen.findByRole('alert')).toHaveTextContent(/Connect your Arena log/)
  })

  it('an uploaded Player.log replaces the demo games with the player’s own', async () => {
    renderApp('/app', realServices())
    await userEvent.click(screen.getByRole('button', { name: /^Sync$/ }))
    const input = await screen.findByTestId('log-upload')
    const file = new File([logText], 'Player.log', { type: 'text/plain' })
    Object.defineProperty(file, 'text', { value: async () => logText })
    fireEvent.change(input, { target: { files: [file] } })
    expect(await screen.findByText(/Your games from Arena/)).toBeInTheDocument()
    await waitFor(() => expect(screen.getAllByText(/Mono Red Aggro v2/).length).toBeGreaterThan(0))
  })

  it('switches back to demo games and to mine again', async () => {
    const svc = realServices([{ name: 'Player.log', text: logText }])
    renderApp('/app', svc)
    await userEvent.click(screen.getByRole('button', { name: /^Sync$/ }))
    await userEvent.click(await screen.findByRole('button', { name: /Show demo games/ }))
    expect(screen.getByText(/Demo games/)).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: /Show my games/ }))
    expect(screen.getByText(/Your games from Arena/)).toBeInTheDocument()
  })
})
