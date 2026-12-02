import { act, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { FIXTURE_COMMANDERS, FIXTURE_DECKS, FIXTURE_MATCHES, FIXTURE_RANKS, FIXTURE_RUNS } from '../../core/fixtures'
import { AutoSync } from '../../core/services/autoSync'
import { createFakeServices } from '../../core/services/appServices'
import { InMemoryDeckRepository, PlayerDeckRepository, SwitchableDeckRepository } from '../../core/services/deckRepository'
import { InMemoryLogSource } from '../../core/services/logSource'
import { renderApp } from '../../test/renderApp'
import { agoText, autoSyncStatus } from './AutoSyncToggle'
import { AUTO_SYNC_MS } from '../../core/services/autoSync'
import { NOW } from '../../core/clock'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { reconnectShows, RECONNECT_TEXT } from './ReconnectBanner'
import { FIRST_GAMES } from '../../core/firstGames'

/** A log source that says a folder is connected (the browser one needs the File System Access API). */
class FolderSource extends InMemoryLogSource {
  picked = 0
  private folder: boolean
  private picker: boolean
  constructor(folder = true, picker = false) {
    super()
    this.folder = folder
    this.picker = picker
  }
  kind = () => (this.folder ? ('folder' as const) : ('none' as const))
  label = () => 'MTGA folder'
  canPickFolder = () => this.picker
  pickFolder = async (): Promise<'ok' | 'cancelled' | 'no-log' | 'unsupported'> => {
    this.picked++
    this.folder = true
    return 'ok'
  }
}

const playerServices = () => {
  localStorage.clear()
  const demo = new InMemoryDeckRepository(FIXTURE_DECKS, FIXTURE_MATCHES, { runs: FIXTURE_RUNS, commanders: FIXTURE_COMMANDERS, ranks: FIXTURE_RANKS })
  const decks = new SwitchableDeckRepository(demo, new PlayerDeckRepository(), 'player')
  return { ...createFakeServices({ stepMs: 0, delayMs: 0 }), decks }
}

afterEach(() => {
  vi.useRealTimers()
  localStorage.clear()
})

describe('auto-sync: when the last sync was, no countdown', () => {
  it('checks every 30 minutes on its own (games arrive when a match ends)', () => {
    expect(AUTO_SYNC_MS).toBe(30 * 60_000)
    expect(new AutoSync({ syncQuietly: async () => {} }).intervalMs).toBe(AUTO_SYNC_MS)
  })

  it('says how long ago, in words', () => {
    const now = Date.parse('2026-12-02T12:00:00Z')
    const ago = (s: number) => agoText(new Date(now - s * 1000).toISOString(), now)
    expect(ago(20)).toBe('just now')
    expect(ago(4 * 60 + 30)).toBe('4 min ago')
    expect(ago(2 * 3600 + 5)).toBe('2 h ago')
    expect(ago(30 * 3600)).toBe('yesterday')
    expect(ago(3 * 86400)).toBe('3 days ago')
  })

  it('shows the last sync beside the Sync button while auto-sync watches a folder, and no countdown', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true })
    vi.setSystemTime(Date.parse(NOW)) // the fake Sync stamps NOW
    const services = createFakeServices({ stepMs: 0, delayMs: 0 })
    const auto = new AutoSync({ syncQuietly: async () => {} })
    renderApp('/app', { ...services, logs: new FolderSource(), autoSync: auto })
    act(() => auto.start())
    await userEvent.click(screen.getByRole('button', { name: 'Sync' }))
    // What it found first, then (once that is no longer news) when it was.
    await waitFor(() => expect(screen.getByTestId('sync-summary')).toHaveTextContent('Synced · 6 new games'))
    expect(screen.getByTestId('sync-auto')).toHaveTextContent('Auto on')
    await act(async () => {
      await vi.advanceTimersByTimeAsync(5 * 60_000)
    })
    expect(screen.getByTestId('sync-summary')).toHaveTextContent('Synced 5 min ago')
    await userEvent.click(screen.getByRole('button', { name: /sync details/i }))
    expect(screen.getByTestId('sync-last')).toHaveTextContent('Synced 5 min ago')
    expect(screen.getByTestId('autosync-state')).toHaveTextContent('On')
    expect(screen.queryByText(/Next sync/)).not.toBeInTheDocument()
    expect(document.querySelector('[class*="countdown"]')).toBeNull()
    act(() => auto.stop())
  })
})

describe('auto-sync switch in the sync details', () => {
  it('says what auto-sync is doing', () => {
    const now = Date.parse('2026-12-02T12:00:00Z')
    const base = { on: true, folder: true, busy: false, needsPermission: false, lastSyncedAt: '2026-12-02T11:56:00Z', now }
    expect(autoSyncStatus(base)).toBe('Last sync 4 min ago')
    expect(autoSyncStatus({ ...base, lastSyncedAt: null })).toBe('On')
    expect(autoSyncStatus({ ...base, busy: true })).toBe('Syncing…')
    expect(autoSyncStatus({ ...base, needsPermission: true })).toBe('Paused: press Sync to allow access')
    expect(autoSyncStatus({ ...base, folder: false })).toBe('Needs the folder')
    expect(autoSyncStatus({ ...base, on: false })).toBe('Off · last sync 4 min ago')
    expect(autoSyncStatus({ ...base, on: false, lastSyncedAt: null })).toBe('Off')
  })

  it('turns auto-sync off and on (the Settings switch), and asks for the folder when there is none', async () => {
    const services = { ...createFakeServices({ stepMs: 0, delayMs: 0 }), autoSync: new AutoSync({ syncQuietly: async () => {} }) }
    renderApp('/app', services)
    // In the bar it reads as paused; the details say why and hold the switch.
    expect(await screen.findByTestId('sync-auto')).toHaveTextContent('Auto paused')
    await userEvent.click(screen.getByRole('button', { name: /sync details/i }))
    const sw = await screen.findByRole('switch', { name: 'Auto-sync' })
    // On by default, but an in-memory log isn't a folder, so it asks for one.
    expect(sw).toHaveAttribute('aria-checked', 'true')
    expect(screen.getByTestId('autosync-state')).toHaveTextContent('Needs the folder')
    expect(screen.getByRole('link', { name: 'Connect' })).toHaveAttribute('href', '/app/settings#arena-log')
    await userEvent.click(sw)
    expect(services.settings.get().autoSync).toBe(false)
    expect(sw).toHaveAttribute('aria-checked', 'false')
    expect(screen.getByTestId('autosync-state')).toHaveTextContent('Off')
    expect(screen.queryByRole('link', { name: 'Connect' })).not.toBeInTheDocument()
    await userEvent.click(sw)
    expect(services.settings.get().autoSync).toBe(true)
  })

  it('its Connect link opens Settings at the Arena log section', async () => {
    const seen: string[] = []
    // jsdom has no scrollIntoView: record which element the page asks to scroll to.
    Object.defineProperty(Element.prototype, 'scrollIntoView', { configurable: true, value(this: Element) { seen.push(this.id) } })
    try {
      renderApp('/app/settings#arena-log')
      await screen.findByRole('heading', { name: 'Arena log' })
      expect(seen).toContain('arena-log')
    } finally {
      delete (Element.prototype as { scrollIntoView?: unknown }).scrollIntoView
    }
  })

  it('the Sync icon spins the way its arrows point (counterclockwise) while syncing', () => {
    const css = readFileSync(join(__dirname, 'topbarSync.css'), 'utf8')
    expect(css).toMatch(/@keyframes sync-turn \{ to \{ transform: rotate\(-360deg\); \} \}/)
    expect(css).toMatch(/\.tsync__spin \{[^}]*animation: sync-turn /)
  })
})

describe('first games', () => {
  it('the player’s own dashboard with no games says how the first ones arrive', async () => {
    renderApp('/app', playerServices())
    expect(await screen.findByRole('heading', { name: FIRST_GAMES.title })).toBeInTheDocument()
    expect(screen.getByTestId('play-a-game-first')).toHaveTextContent(FIRST_GAMES.connectFirst)
    expect(screen.queryByRole('heading', { name: 'Monthly win rate' })).not.toBeInTheDocument()
  })

  it('with a watched folder it says the games show up by themselves', async () => {
    const auto = new AutoSync({ syncQuietly: async () => {} })
    auto.start()
    renderApp('/app', { ...playerServices(), logs: new FolderSource(), autoSync: auto })
    expect(await screen.findByTestId('play-a-game-first')).toHaveTextContent('Connected to “MTGA folder”')
    expect(screen.getByTestId('watching-for-games')).toHaveTextContent('Watching for new games…')
    auto.stop()
  })

  it('demo data keeps its full dashboard', async () => {
    renderApp('/app')
    expect(await screen.findByRole('heading', { name: 'Monthly win rate' })).toBeInTheDocument()
    expect(screen.queryByTestId('play-a-game-first')).not.toBeInTheDocument()
  })
})

describe('reconnect banner', () => {
  const base = { signedIn: true, canPickFolder: true, ready: true, kind: 'none', syncedBefore: true, phone: false, dismissed: false }
  it('shows only for a signed-in player who synced before and has no folder in this browser', () => {
    expect(reconnectShows(base)).toBe(true)
    for (const k of ['signedIn', 'canPickFolder', 'ready', 'syncedBefore'] as const) expect(reconnectShows({ ...base, [k]: false })).toBe(false)
    expect(reconnectShows({ ...base, kind: 'folder' })).toBe(false)
    expect(reconnectShows({ ...base, phone: true })).toBe(false)
    expect(reconnectShows({ ...base, dismissed: true })).toBe(false)
  })

  it('Connect picks the folder, turns auto-sync on and syncs; Not now hides it', async () => {
    const services = createFakeServices({ stepMs: 0, delayMs: 0 })
    const logs = new FolderSource(false, true)
    services.settings.set({ autoSync: false })
    await act(async () => {
      services.auth.continueAsGuest()
      await services.sync.sync()
    })
    const syncSpy = vi.spyOn(services.sync, 'sync')
    renderApp('/app', { ...services, logs })
    const region = await screen.findByRole('region', { name: 'Reconnect your log folder' })
    expect(region).toHaveTextContent(RECONNECT_TEXT.connect)
    await userEvent.click(screen.getByRole('button', { name: 'Connect' }))
    // Connect shows where the folder is first; the picker opens from the guide.
    await userEvent.click(within(screen.getByRole('region', { name: 'Find the MTGA folder' })).getByRole('button', { name: 'Open the folder picker' }))
    expect(logs.picked).toBe(1)
    expect(services.settings.get().autoSync).toBe(true)
    expect(syncSpy).toHaveBeenCalled()
  })

  it('Not now remembers the choice', async () => {
    const services = createFakeServices({ stepMs: 0, delayMs: 0 })
    await act(async () => {
      services.auth.continueAsGuest()
      await services.sync.sync()
    })
    renderApp('/app', { ...services, logs: new FolderSource(false, true) })
    await userEvent.click(await screen.findByRole('button', { name: 'Not now' }))
    expect(screen.queryByRole('region', { name: 'Reconnect your log folder' })).not.toBeInTheDocument()
    expect(localStorage.getItem('acl-reconnect-dismissed')).toBe('1')
  })
})

describe('Detailed Logs guidance', () => {
  const withDetailed = (d: 'on' | 'off' | null) => {
    const services = createFakeServices({ stepMs: 0, delayMs: 0 })
    Object.assign(services.sync, { detailedLogs: d })
    return services
  }
  it('the dashboard warns when the newest log says Detailed Logs is off', async () => {
    renderApp('/app', withDetailed('off'))
    expect(await screen.findByTestId('detailed-logs-off')).toHaveTextContent('Options › Account › check Detailed Logs (Plugin Support)')
  })
  it('Settings shows whether it is on, or how to turn it on before the first Sync', async () => {
    renderApp('/app/settings', withDetailed(null))
    expect(await screen.findByTestId('detailed-logs-status')).toHaveTextContent('Before you play: turn on Detailed Logs')
  })
  it('says so when it is on', async () => {
    renderApp('/app/settings', withDetailed('on'))
    expect(await screen.findByTestId('detailed-logs-status')).toHaveTextContent('Detailed Logs is on')
    expect(screen.queryByTestId('detailed-logs-off')).not.toBeInTheDocument()
  })
})
