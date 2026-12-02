import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { act, fireEvent, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { setRealClock } from '../../core/clock'
import { FIRST_GAMES } from '../../core/firstGames'
import { FIXTURE_DECKS, FIXTURE_MATCHES } from '../../core/fixtures'
import { createFakeServices, type AppServices } from '../../core/services/appServices'
import { AutoSync } from '../../core/services/autoSync'
import { InMemoryCardService } from '../../core/services/cardService'
import { InMemoryDeckRepository, PlayerDeckRepository, SwitchableDeckRepository } from '../../core/services/deckRepository'
import { InMemoryLogSource, type FolderState, type PickResult, type ReadResult } from '../../core/services/logSource'
import { LogSyncService } from '../../core/services/logSyncService'
import { GAMES_SAFE, syncProblemText, syncWarning } from '../../core/syncProblems'
import { renderApp } from '../../test/renderApp'

const logText = readFileSync(join(__dirname, '../../core/log/fixtures/player_full.log'), 'utf8')

/** A connected folder whose state the test sets (the browser one needs the File System Access API). */
class FolderSource extends InMemoryLogSource {
  state: FolderState = 'ok'
  name = 'MTGA Logs'
  nextPick: PickResult = 'ok'
  picks: unknown[] = []
  checks = 0
  /** What a read answers instead of the log, when set. */
  failWith: ReadResult | null = null
  constructor(state: FolderState = 'ok') {
    super([{ name: 'Player.log', text: logText }])
    this.state = state
  }
  kind = () => 'folder' as const
  label = () => `${this.name} folder`
  canPickFolder = () => true
  folderState = () => this.state
  folderName = () => this.name
  set(state: FolderState) {
    this.state = state
    this.changed()
  }
  pickFolder = async (opts?: unknown): Promise<PickResult> => {
    this.picks.push(opts)
    if (this.nextPick === 'ok' || this.nextPick === 'no-log') this.set(this.nextPick)
    return this.nextPick
  }
  check = async () => {
    this.checks++
  }
  async read(opts: { quiet?: boolean; reader?: string } = {}): Promise<ReadResult> {
    if (this.failWith) return this.failWith
    if (this.state !== 'ok') return { kind: this.state }
    return super.read(opts)
  }
}

function realServices(logs: InMemoryLogSource, opts: { player?: boolean } = {}): AppServices & { sync: LogSyncService } {
  const base = createFakeServices({ stepMs: 0, delayMs: 0 })
  const decks = new SwitchableDeckRepository(new InMemoryDeckRepository(FIXTURE_DECKS, FIXTURE_MATCHES), new PlayerDeckRepository(), opts.player ? 'player' : undefined)
  const cards = new InMemoryCardService()
  const sync = new LogSyncService(logs, cards, decks, { minStepMs: 0 })
  return { ...base, decks, logs, cards, sync, autoSync: new AutoSync(sync) }
}

const pressSync = () => userEvent.click(screen.getByRole('button', { name: /^Sync( again)?$/ }))

afterEach(() => {
  vi.useRealTimers()
  localStorage.clear()
  setRealClock(false)
})

describe('dropping Player.log on the page', () => {
  const logFile = (name = 'Player.log') => {
    const file = new File([logText], name, { type: 'text/plain' })
    Object.defineProperty(file, 'text', { value: async () => logText })
    return file
  }

  it('shows where to drop while dragging, and syncs the dropped log', async () => {
    renderApp('/app', realServices(new InMemoryLogSource()))
    expect(screen.getByText(/Demo games/)).toBeInTheDocument()
    fireEvent.dragEnter(window, { dataTransfer: { types: ['Files'], files: [] } })
    expect(screen.getByText('Drop Player.log to sync')).toBeInTheDocument()
    fireEvent.drop(window, { dataTransfer: { types: ['Files'], files: [logFile()] } })
    expect(await screen.findByText(/Your games from Arena/)).toBeInTheDocument()
    expect(screen.queryByText('Drop Player.log to sync')).not.toBeInTheDocument()
    await waitFor(() => expect(screen.getAllByText(/Mono Red Aggro v2/).length).toBeGreaterThan(0))
  })

  it('ignores a dropped file that is not a log, and dragged text', async () => {
    const services = realServices(new InMemoryLogSource())
    const spy = vi.spyOn(services.sync, 'syncFiles')
    renderApp('/app', services)
    fireEvent.dragEnter(window, { dataTransfer: { types: ['text/plain'], files: [] } })
    expect(screen.queryByText('Drop Player.log to sync')).not.toBeInTheDocument()
    fireEvent.drop(window, { dataTransfer: { types: ['Files'], files: [new File(['x'], 'holiday.png')] } })
    expect(spy).not.toHaveBeenCalled()
    expect(screen.getByText(/Demo games/)).toBeInTheDocument()
  })

  it('leaving without dropping takes the overlay away', () => {
    renderApp('/app', realServices(new InMemoryLogSource()))
    fireEvent.dragEnter(window, { dataTransfer: { types: ['Files'], files: [] } })
    fireEvent.dragLeave(window)
    expect(screen.queryByText('Drop Player.log to sync')).not.toBeInTheDocument()
  })
})

describe('a Sync that could not read the log', () => {
  it('failed: says so with the reason (cleaned up) and the fixes, and is not left on "Reading Player.log"', async () => {
    const logs = new FolderSource()
    logs.failWith = { kind: 'failed', message: 'The file\u0007 is locked.' }
    renderApp('/app', realServices(logs))
    await pressSync()
    const alert = await screen.findByRole('alert')
    expect(alert).toHaveTextContent('Sync couldn’t read your log')
    expect(alert).toHaveTextContent('(The file is locked.)')
    expect(alert).toHaveTextContent(GAMES_SAFE)
    expect(within(alert).getByRole('button', { name: 'Pick the folder again' })).toBeInTheDocument()
    expect(within(alert).getByRole('button', { name: 'Upload log instead' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /^Sync$/ })).toHaveAttribute('aria-busy', 'false')
  })

  it('stuck: explains the folder Chrome won’t answer about; picking it again fixes it', async () => {
    const logs = new FolderSource('stuck')
    renderApp('/app', realServices(logs))
    await pressSync()
    const alert = await screen.findByRole('alert')
    expect(alert).toHaveTextContent('Chrome isn’t answering about your log folder')
    expect(alert).toHaveTextContent('“MTGA Logs”')
    expect(alert).toHaveTextContent(GAMES_SAFE)
    // Still stuck after picking again: the next thing to try.
    logs.nextPick = 'stuck'
    await userEvent.click(within(alert).getByRole('button', { name: 'Pick the folder again' }))
    expect(logs.picks).toHaveLength(1)
    expect(await within(alert).findByRole('status')).toHaveTextContent('Chrome still can’t open your log folder')
    // Picked again and Chrome answers: it syncs.
    logs.nextPick = 'ok'
    await userEvent.click(within(alert).getByRole('button', { name: 'Pick the folder again' }))
    expect(await screen.findByText(/Your games from Arena/)).toBeInTheDocument()
    expect(screen.queryByText('Chrome isn’t answering about your log folder')).not.toBeInTheDocument()
  })

  it('stuck: "Show me how" opens the folder steps, and upload is offered', async () => {
    renderApp('/app', realServices(new FolderSource('stuck')))
    await pressSync()
    const alert = await screen.findByRole('alert')
    expect(within(alert).getByRole('button', { name: 'Upload log instead' })).toBeInTheDocument()
    await userEvent.click(within(alert).getByRole('button', { name: 'Show me how' }))
    expect(screen.getByRole('region', { name: 'Find the MTGA folder' })).toBeInTheDocument()
  })

  it('no Player.log: says what is missing and offers another folder', async () => {
    renderApp('/app', realServices(new FolderSource('no-log')))
    await pressSync()
    const alert = await screen.findByRole('alert')
    expect(alert).toHaveTextContent('No game log found')
    expect(alert).toHaveTextContent('there’s no Player.log in it yet')
    expect(within(alert).getByRole('button', { name: 'Pick another folder' })).toBeInTheDocument()
  })
})

describe('the standing warning beside Sync', () => {
  it('says the connected folder has no Player.log, looks again every 30 s, and goes when Arena writes one', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true })
    const logs = new FolderSource('no-log')
    renderApp('/app', realServices(logs))
    const warn = await screen.findByTestId('autosync-warn')
    expect(warn).toHaveTextContent('No Player.log in “MTGA Logs”')
    expect(logs.checks).toBe(0)
    await act(() => vi.advanceTimersByTimeAsync(61_000))
    expect(logs.checks).toBe(2)
    act(() => logs.set('ok'))
    expect(screen.queryByTestId('autosync-warn')).not.toBeInTheDocument()
    await act(() => vi.advanceTimersByTimeAsync(61_000))
    expect(logs.checks).toBe(2) // nothing to look for any more
  })

  it('says when Chrome has stopped answering about the folder', async () => {
    renderApp('/app', realServices(new FolderSource('stuck')))
    expect(await screen.findByTestId('autosync-warn')).toHaveTextContent('Chrome isn’t answering about “MTGA Logs”')
  })

  it('says when an automatic sync could not read the log', async () => {
    const logs = new FolderSource()
    logs.failWith = { kind: 'failed', message: 'locked' }
    const services = realServices(logs)
    renderApp('/app', services)
    await act(async () => {
      await services.sync.syncQuietly()
    })
    expect(await screen.findByTestId('autosync-warn')).toHaveTextContent('The last sync couldn’t read your log')
    // And the dashboard explains, with the fixes.
    expect(screen.getByRole('alert')).toHaveTextContent('Sync couldn’t read your log')
  })

  it('says when auto-sync itself broke', async () => {
    const services = realServices(new FolderSource())
    const broken = new AutoSync({ syncQuietly: async () => { throw new Error('disk\u0000 on fire') } }, 1000)
    vi.useFakeTimers({ shouldAdvanceTime: true })
    renderApp('/app', { ...services, autoSync: broken })
    broken.start()
    await act(() => vi.advanceTimersByTimeAsync(1000))
    expect(await screen.findByTestId('autosync-warn')).toHaveTextContent('Auto-sync failed: disk on fire')
    broken.stop()
  })

  it('is quiet when all is well', async () => {
    renderApp('/app', realServices(new FolderSource()))
    expect(await screen.findByTestId('topbar-sync')).not.toHaveAttribute('data-state', 'warn')
    expect(screen.queryByTestId('autosync-warn')).not.toBeInTheDocument()
  })

  it('the words (pure)', () => {
    expect(syncWarning({ folderState: 'ok' })).toBe('')
    expect(syncWarning({ folderState: null, problem: 'no-source' })).toBe('')
    expect(syncWarning({ folderState: 'no-log', folder: 'MTGA' })).toMatch(/^No Player\.log in “MTGA”/)
    expect(syncWarning({ folderState: 'ok', problem: 'stuck' })).toMatch(/^Chrome isn’t answering about your log folder/)
    expect(syncWarning({ folderState: 'ok', problem: 'failed' })).toMatch(/couldn’t read your log/)
    expect(syncWarning({ folderState: 'ok', autoError: 'x'.repeat(500) }).length).toBeLessThan(160)
  })
})

describe('connecting a folder that has no Player.log yet', () => {
  it('keeps the folder, turns auto-sync on and says what is missing', async () => {
    const logs = new FolderSource('ok')
    logs.nextPick = 'no-log'
    const services = realServices(logs)
    services.settings.set({ autoSync: false })
    renderApp('/app/settings', services)
    await userEvent.click(await screen.findByRole('button', { name: 'Choose another folder' }))
    const guide = screen.getByRole('region', { name: 'Find the MTGA folder' })
    await userEvent.click(within(guide).getByRole('button', { name: 'Open the folder picker' }))
    expect(await within(guide).findByRole('status')).toHaveTextContent('Arena hasn’t written a game log there yet')
    expect(services.settings.get().autoSync).toBe(true)
    expect(logs.folderState()).toBe('no-log')
  })

  it('the empty dashboard says the log is what is missing', async () => {
    renderApp('/app', realServices(new FolderSource('no-log'), { player: true }))
    expect(await screen.findByTestId('play-a-game-first')).toHaveTextContent(FIRST_GAMES.noLog('MTGA Logs'))
  })

  it('a Mac gets the launch-option check, Windows the MTGA folder (pure)', () => {
    expect(syncProblemText('no-log', { folder: 'MTGA Logs', mac: true }).body).toContain('/Documents/MTGA Logs/Player.log')
    expect(syncProblemText('no-log', { folder: 'Stuff' }).body).toContain('Arena’s MTGA folder')
    expect(syncProblemText('still-stuck', { mac: true }).body).toContain('Files and Folders')
    expect(syncProblemText('still-stuck', {}).body).toContain('close every window')
    expect(syncProblemText('failed', { detail: 'a\u0001b' }).body).toContain('(ab)')
    expect(FIRST_GAMES.noLog('MTGA Logs', true)).toContain('launch option')
  })
})
