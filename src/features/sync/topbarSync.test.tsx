import { act, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import { AutoSync } from '../../core/services/autoSync'
import { syncWarningShort } from '../../core/syncProblems'
import { renderApp } from '../../test/renderApp'
import { TestFolder, syncServices } from '../../test/syncServices'
import { autoSyncShort } from './AutoSyncToggle'
import { syncSummary } from './TopbarSync'

const realMatchMedia = window.matchMedia
/** Every max-width query matches: the narrow layout. */
function phone() {
  window.matchMedia = (q: string) => ({ matches: q.includes('max-width'), media: q, onchange: null, addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {}, dispatchEvent: () => false }) as MediaQueryList
}
afterEach(() => {
  window.matchMedia = realMatchMedia
  localStorage.clear()
})

const cluster = () => screen.findByTestId('topbar-sync')
const MAIN_ROUTES = ['/app', '/app/decks/ember-rush', '/app/analysis', '/app/coach', '/app/constructed', '/app/brawl', '/app/limited', '/app/ladders', '/app/overlay', '/app/export', '/app/settings']

describe('one Sync, in the top bar', () => {
  it.each(MAIN_ROUTES)('%s has exactly one Sync control, in the top bar', async (path) => {
    renderApp(path, syncServices(new TestFolder()))
    await screen.findByRole('heading', { level: 1 })
    const all = screen.getAllByRole('button', { name: 'Sync' })
    expect(all).toHaveLength(1)
    expect(document.querySelector('.topbar')).toContainElement(all[0])
    expect(screen.getAllByTestId('topbar-sync')).toHaveLength(1)
    // Nothing of the old per-page Sync is left in the page itself.
    const page = document.querySelector('.shell__main')!
    expect(within(page as HTMLElement).queryByRole('button', { name: /^Sync/ })).not.toBeInTheDocument()
    expect(within(page as HTMLElement).queryByRole('switch', { name: 'Auto-sync' })).not.toBeInTheDocument()
    expect(within(await cluster()).getByTestId('sync-summary')).toHaveTextContent('Never synced')
  })

  it('sits before the account control and the theme toggle', async () => {
    renderApp('/app')
    const right = document.querySelector('.topbar__right')!
    const order = [...right.children].map((el) => el.getAttribute('data-testid') ?? el.className)
    expect(order).toEqual(['topbar-sync', 'account-chip', 'theme-toggle'])
  })

  it('a shared public profile has none', async () => {
    renderApp('/app/u/nobody')
    await screen.findByRole('heading', { level: 1, name: 'Not shared' })
    expect(screen.queryByTestId('topbar-sync')).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Sync' })).not.toBeInTheDocument()
  })

  it('stays put from page to page (it is the shell’s, not the page’s)', async () => {
    renderApp('/app/settings', syncServices(new TestFolder()))
    await userEvent.click(within(await cluster()).getByRole('button', { name: 'Sync' }))
    await waitFor(() => expect(within(screen.getByTestId('topbar-sync')).getByRole('status')).toHaveTextContent('Synced · 3 new games'))
    await userEvent.click(screen.getByRole('link', { name: 'Coach' }))
    await screen.findByRole('heading', { level: 1, name: /coach/i })
    expect(within(screen.getByTestId('topbar-sync')).getByRole('status')).toHaveTextContent('Synced · 3 new games')
  })
})

describe('status text', () => {
  const now = Date.parse('2026-12-02T12:00:00Z')
  const base = { phase: 'idle' as const, fresh: false, added: 0, warning: '', lastSyncedAt: '2026-12-02T11:56:00Z', now }

  it('says when the last sync was, or that there was none', () => {
    expect(syncSummary(base)).toBe('Synced 4 min ago')
    expect(syncSummary({ ...base, lastSyncedAt: null })).toBe('Never synced')
  })

  it('names the step while a sync runs', () => {
    expect(syncSummary({ ...base, phase: 'reading' })).toBe('Reading Player.log')
    expect(syncSummary({ ...base, phase: 'parsing' })).toBe('Finding new games')
    expect(syncSummary({ ...base, phase: 'merging' })).toBe('Adding them to your decks')
  })

  it('says what a sync found while that is news, then goes back to when', () => {
    expect(syncSummary({ ...base, phase: 'saved', fresh: true, added: 3 })).toBe('Synced · 3 new games')
    expect(syncSummary({ ...base, phase: 'saved', fresh: true, added: 1 })).toBe('Synced · 1 new game')
    expect(syncSummary({ ...base, phase: 'saved', fresh: true, added: 0 })).toBe('Synced · no new games')
    expect(syncSummary({ ...base, phase: 'saved', fresh: false, added: 3 })).toBe('Synced 4 min ago')
  })

  it('a standing problem takes the line, but never over a running sync', () => {
    expect(syncSummary({ ...base, warning: 'No Player.log found' })).toBe('No Player.log found')
    expect(syncSummary({ ...base, phase: 'saved', fresh: true, added: 2, warning: 'Last sync failed' })).toBe('Last sync failed')
    expect(syncSummary({ ...base, phase: 'reading', warning: 'No Player.log found' })).toBe('Reading Player.log')
  })

  it('auto-sync is on, off or paused', () => {
    const f = { on: true, folder: true, busy: false, needsPermission: false, lastSyncedAt: null, now }
    expect(autoSyncShort(f)).toBe('Auto on')
    expect(autoSyncShort({ ...f, on: false })).toBe('Auto off')
    expect(autoSyncShort({ ...f, needsPermission: true })).toBe('Auto paused')
    // On, with no folder to watch: it isn't running.
    expect(autoSyncShort({ ...f, folder: false })).toBe('Auto paused')
    expect(autoSyncShort({ ...f, on: false, folder: false })).toBe('Auto off')
  })

  it('each problem has a few words for the bar', () => {
    expect(syncWarningShort({ folderState: 'ok' })).toBe('')
    expect(syncWarningShort({ folderState: 'stuck' })).toBe('Log folder not answering')
    expect(syncWarningShort({ folderState: 'no-log' })).toBe('No Player.log found')
    expect(syncWarningShort({ folderState: 'ok', problem: 'denied' })).toBe('Log folder blocked')
    expect(syncWarningShort({ folderState: 'ok', problem: 'failed' })).toBe('Last sync failed')
    expect(syncWarningShort({ folderState: null, autoError: 'boom' })).toBe('Auto-sync failed')
  })
})

describe('the cluster in the top bar', () => {
  const withAuto = (logs = new TestFolder()) => syncServices(logs)

  it('shows the last sync and auto-sync at a glance', async () => {
    renderApp('/app/coach', withAuto())
    const c = await cluster()
    expect(within(c).getByTestId('sync-summary')).toHaveTextContent('Never synced')
    expect(within(c).getByTestId('sync-auto')).toHaveTextContent('Auto on')
    expect(c).toHaveAttribute('data-state', 'idle')
  })

  it('its status opens the details: last sync and the Auto-sync switch', async () => {
    const services = withAuto()
    renderApp('/app/coach', services)
    const c = await cluster()
    const status = within(c).getByRole('button', { name: /sync details/i })
    expect(status).toHaveAttribute('aria-expanded', 'false')
    expect(screen.queryByRole('switch', { name: 'Auto-sync' })).not.toBeInTheDocument()
    await userEvent.click(status)
    expect(status).toHaveAttribute('aria-expanded', 'true')
    const details = screen.getByTestId('sync-details')
    expect(within(details).getByTestId('sync-last')).toHaveTextContent('Never synced')
    const sw = within(details).getByRole('switch', { name: 'Auto-sync' })
    expect(sw).toHaveAttribute('aria-checked', 'true')
    await userEvent.click(sw)
    expect(services.settings.get().autoSync).toBe(false)
    expect(within(c).getByTestId('sync-auto')).toHaveTextContent('Auto off')
    expect(c).toHaveAttribute('data-state', 'off')
    // The wide details hold no second Sync button.
    expect(screen.getAllByRole('button', { name: 'Sync' })).toHaveLength(1)
    await userEvent.keyboard('{Escape}')
    expect(status).toHaveAttribute('aria-expanded', 'false')
    expect(screen.queryByTestId('sync-details')).not.toBeInTheDocument()
  })

  it('a click outside closes the details', async () => {
    renderApp('/app/coach', withAuto())
    await userEvent.click(within(await cluster()).getByRole('button', { name: /sync details/i }))
    expect(screen.getByTestId('sync-details')).toBeInTheDocument()
    await userEvent.click(screen.getByRole('heading', { level: 1 }))
    expect(screen.queryByTestId('sync-details')).not.toBeInTheDocument()
  })

  it('a sync says what it found (announced), and the details say when', async () => {
    renderApp('/app/settings', withAuto())
    const c = await cluster()
    await userEvent.click(within(c).getByRole('button', { name: 'Sync' }))
    await waitFor(() => expect(within(c).getByRole('status')).toHaveTextContent('Synced · 3 new games'))
    expect(within(c).getByTestId('sync-summary')).toHaveTextContent('Synced · 3 new games')
    expect(c).toHaveAttribute('data-state', 'ok')
    await userEvent.click(within(c).getByRole('button', { name: /sync details/i }))
    expect(screen.getByTestId('sync-last')).toHaveTextContent('Synced just now')
    expect(screen.getByTestId('sync-details')).toHaveTextContent('5 decks, 3 games in the log')
  })

  it('a problem shows compactly in the bar and in full in the details', async () => {
    renderApp('/app/coach', withAuto(new TestFolder({ state: 'no-log' })))
    const c = await cluster()
    await waitFor(() => expect(c).toHaveAttribute('data-state', 'warn'))
    expect(within(c).getByTestId('sync-summary')).toHaveTextContent('No Player.log found')
    // Announced in full.
    expect(within(c).getByRole('status')).toHaveTextContent('No Player.log in “MTGA Logs”. Open Arena so it writes one, or pick Arena’s log folder.')
    await userEvent.click(within(c).getByRole('button', { name: /sync details/i }))
    expect(screen.getByTestId('sync-warning')).toHaveTextContent('No Player.log in “MTGA Logs”. Open Arena so it writes one, or pick Arena’s log folder.')
  })

  it('paused: auto-sync is waiting for a click on Sync', async () => {
    const auto = new AutoSync({ syncQuietly: async () => {}, problem: 'needs-permission' })
    renderApp('/app/coach', { ...syncServices(new TestFolder()), autoSync: auto })
    const c = await cluster()
    await act(async () => {
      auto.start()
      auto.syncNow()
      await Promise.resolve()
    })
    await waitFor(() => expect(within(c).getByTestId('sync-auto')).toHaveTextContent('Auto paused'))
    expect(c).toHaveAttribute('data-state', 'paused')
    await userEvent.click(within(c).getByRole('button', { name: /sync details/i }))
    expect(screen.getByTestId('autosync-state')).toHaveTextContent('Paused: press Sync to allow access')
    act(() => auto.stop())
  })
})

describe('at phone width', () => {
  it('collapses to one icon button with the status in its name', async () => {
    phone()
    renderApp('/app/coach', syncServices(new TestFolder()))
    const c = await cluster()
    expect(c).toHaveAttribute('data-layout', 'icon')
    const buttons = within(c).getAllByRole('button')
    expect(buttons).toHaveLength(1)
    expect(buttons[0]).toHaveAccessibleName('Sync status: Never synced')
    expect(buttons[0]).toHaveAttribute('aria-haspopup', 'dialog')
    expect(c.querySelector('.tsync__badge')).not.toBeNull()
    // No words in the bar.
    expect(within(c).queryByTestId('sync-summary')).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Sync' })).not.toBeInTheDocument()
  })

  it('opens a sheet with the status, the last sync, the Auto-sync switch and Sync', async () => {
    phone()
    const services = syncServices(new TestFolder())
    renderApp('/app/coach', services)
    await userEvent.click(within(await cluster()).getByRole('button', { name: /^Sync status/ }))
    const sheet = await screen.findByRole('dialog', { name: 'Sync' })
    expect(within(sheet).getByTestId('sync-last')).toHaveTextContent('Never synced')
    expect(within(sheet).getByRole('switch', { name: 'Auto-sync' })).toHaveAttribute('aria-checked', 'true')
    // The one Sync action, in the sheet.
    expect(screen.getAllByRole('button', { name: 'Sync' })).toHaveLength(1)
    await userEvent.click(within(sheet).getByRole('button', { name: 'Sync' }))
    await waitFor(() => expect(within(sheet).getByTestId('sync-found')).toHaveTextContent('3 new games · 5 decks, 3 games in the log'))
    expect(within(sheet).getByTestId('sync-last')).toHaveTextContent('Synced just now')
    expect(services.decks.source()).toBe('player')
    expect(screen.getByTestId('topbar-sync')).toHaveAttribute('data-state', 'ok')
  })

  it('a problem marks the icon and is announced', async () => {
    phone()
    renderApp('/app/coach', syncServices(new TestFolder({ state: 'stuck' })))
    const c = await cluster()
    await waitFor(() => expect(c).toHaveAttribute('data-state', 'warn'))
    expect(within(c).getByRole('button')).toHaveAccessibleName('Sync status: Log folder not answering')
    expect(within(c).getByRole('status')).toHaveTextContent('Chrome isn’t answering about “MTGA Logs”')
  })
})

describe('the cluster’s styles', () => {
  const css = readFileSync(join(__dirname, 'topbarSync.css'), 'utf8')
  const shell = readFileSync(join(__dirname, '../shell/shell.css'), 'utf8')

  it('is as tall as its neighbours in the bar, and every target is at least 44px', () => {
    expect(css).toMatch(/\.tsync \{[^}]*--tsync-h: 44px/)
    expect(css).toMatch(/\.tsync__btn, \.tsync__status \{[^}]*height: var\(--tsync-h\)/)
    expect(css).toMatch(/\.tsync__icon-btn \{[^}]*width: var\(--tsync-h\); height: var\(--tsync-h\)/)
    expect(shell).toMatch(/\.theme-toggle \{\s*flex: none; width: 44px; height: 44px/)
    expect(css).toMatch(/\.tsync__switch \{[^}]*min-height: 44px/)
  })

  it('has no colored bar down one side of a box', () => {
    expect(css).not.toMatch(/border-(left|right|inline-start|inline-end):\s*[2-9]px/)
    expect(css).not.toMatch(/box-shadow:\s*inset\s+-?[2-9]px 0 0/)
  })

  it('hover is for pointers that hover; motion honours reduced motion', () => {
    for (const rule of css.match(/^[^@\n][^{\n]*:hover[^{]*\{/gm) ?? []) throw new Error(`ungated hover: ${rule}`)
    expect(css).toMatch(/@media \(prefers-reduced-motion: reduce\)/)
  })

  it('the Sync icon spins the way its arrows point (counterclockwise) while syncing', () => {
    expect(css).toMatch(/@keyframes sync-turn \{ to \{ transform: rotate\(-360deg\); \} \}/)
    expect(css).toMatch(/\.tsync__spin \{[^}]*animation: sync-turn /)
  })
})
