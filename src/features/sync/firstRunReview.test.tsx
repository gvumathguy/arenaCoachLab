import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { act, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router'
import { afterEach, describe, expect, it } from 'vitest'
import { PageHeader } from '../../components/PageHeader'
import { setRealClock } from '../../core/clock'
import { CONFIG, STAYS_IN_BROWSER } from '../../core/config'
import { FIRST_GAMES } from '../../core/firstGames'
import { firstSyncSteps } from '../../core/firstSync'
import { createFakeServices, ServicesProvider } from '../../core/services/appServices'
import { InMemoryCardService } from '../../core/services/cardService'
import { InMemoryDeckRepository } from '../../core/services/deckRepository'
import { InMemoryLogSource } from '../../core/services/logSource'
import { LogSyncService } from '../../core/services/logSyncService'
import { ALLOW_EVERY_VISIT_TIP } from '../../core/syncProblems'
import { AppRoutes } from '../../routes'
import { renderApp } from '../../test/renderApp'
import { TestFolder, syncServices } from '../../test/syncServices'

afterEach(() => {
  localStorage.clear()
  sessionStorage.clear()
  setRealClock(false)
})

const shellNote = () => screen.queryByTestId('shell-sync-note')

describe('when the tutorial opens by itself', () => {
  it('never for a player whose games are already in: the flag is cleared quietly', async () => {
    const services = syncServices(new TestFolder())
    await act(async () => {
      await services.sync.sync()
    })
    services.settings.set({ showTutorial: true })
    renderApp('/app', services)
    expect(await screen.findByRole('heading', { level: 1, name: 'Dashboard' })).toBeInTheDocument()
    expect(screen.queryByRole('heading', { name: 'Welcome to Arena Coach' })).not.toBeInTheDocument()
    await waitFor(() => expect(services.settings.get().showTutorial).toBe(false))
  })

  it('never over a deep link: the page asked for opens, and the tutorial waits for the dashboard', async () => {
    const services = createFakeServices({ stepMs: 0, delayMs: 0 })
    services.settings.set({ showTutorial: true })
    renderApp('/app/settings', services)
    expect(await screen.findByRole('heading', { level: 1, name: 'Settings' })).toBeInTheDocument()
    expect(services.settings.get().showTutorial).toBe(true)
  })

  it('Skip and the last step go back to the page it opened over', async () => {
    const at = (services = createFakeServices({ stepMs: 0, delayMs: 0 })) => render(
      <ServicesProvider services={services}>
        <MemoryRouter initialEntries={[{ pathname: '/app/tutorial', state: { from: '/app/settings' } }]}>
          <AppRoutes />
        </MemoryRouter>
      </ServicesProvider>,
    )
    const first = at()
    await userEvent.click(await screen.findByRole('button', { name: 'Skip' }))
    expect(await screen.findByRole('heading', { level: 1, name: 'Settings' })).toBeInTheDocument()
    first.unmount()
    at()
    await userEvent.click(await screen.findByRole('button', { name: 'Step 6 of 6' }))
    await userEvent.click(screen.getByRole('button', { name: 'Done' }))
    expect(await screen.findByRole('heading', { level: 1, name: 'Settings' })).toBeInTheDocument()
  })
})

describe('a Sync problem on pages other than the dashboard', () => {
  it('the routine "needs one click" is not shown there (the Sync warning and the banner cover it)', async () => {
    const logs = new TestFolder()
    logs.failWith = { kind: 'needs-permission' }
    renderApp('/app/coach', syncServices(logs))
    await userEvent.click(within(await screen.findByTestId('topbar-sync')).getByRole('button', { name: 'Sync' }))
    await waitFor(() => expect(screen.getByRole('button', { name: 'Sync' })).toHaveAttribute('aria-busy', 'false'))
    expect(shellNote()).not.toBeInTheDocument()
  })

  it('nothing connected: no second connect panel above Settings', async () => {
    const services = syncServices(new InMemoryLogSource())
    renderApp('/app/settings', services)
    await userEvent.click(within(await screen.findByTestId('topbar-sync')).getByRole('button', { name: 'Sync' }))
    await waitFor(() => expect(services.sync.problem).toBe('no-source'))
    expect(shellNote()).not.toBeInTheDocument()
    expect(screen.getAllByTestId('log-upload')).toHaveLength(1)
  })

  it('a real problem is a status (not an alert) that can be put away for the session; a different problem shows again', async () => {
    const logs = new TestFolder({ state: 'stuck' })
    const services = syncServices(logs)
    const view = renderApp('/app/settings', services)
    await userEvent.click(within(await screen.findByTestId('topbar-sync')).getByRole('button', { name: 'Sync' }))
    const note = await screen.findByTestId('shell-sync-note')
    expect(note).toHaveAttribute('role', 'status')
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
    await userEvent.click(within(note).getByRole('button', { name: 'Dismiss' }))
    expect(shellNote()).not.toBeInTheDocument()
    // Still put away on the next page.
    view.unmount()
    renderApp('/app/coach', services)
    await screen.findByTestId('topbar-sync')
    expect(shellNote()).not.toBeInTheDocument()
    // Another problem is news.
    logs.set('ok')
    logs.failWith = { kind: 'failed', message: 'locked' }
    await userEvent.click(within(screen.getByTestId('topbar-sync')).getByRole('button', { name: 'Sync' }))
    expect(await screen.findByTestId('shell-sync-note')).toHaveTextContent('Sync couldn’t read your log')
  })
})

describe('tutorial step 3 keeps its result on screen', () => {
  it('shows what the sync found and a Continue button; nothing moves by itself', async () => {
    renderApp('/app/tutorial', syncServices(new TestFolder({ connected: false })))
    await userEvent.click(await screen.findByRole('button', { name: 'Step 3 of 6' }))
    expect(screen.queryByRole('button', { name: 'Continue' })).not.toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Connect the MTGA folder' }))
    await waitFor(() => expect(screen.getByTestId('tutorial-connect-note')).toHaveTextContent('Found 3 matches. You’re all set.'))
    await new Promise((r) => setTimeout(r, 1700))
    expect(screen.getByRole('heading', { level: 1, name: 'Connect Arena’s game log' })).toBeInTheDocument()
    expect(screen.getByTestId('tutorial-connect-note')).toHaveTextContent('Found 3 matches.')
    await userEvent.click(screen.getByRole('button', { name: 'Continue' }))
    expect(screen.getByRole('heading', { level: 1, name: 'What you’ll see' })).toBeInTheDocument()
  })

  it('no Continue when nothing was connected', async () => {
    const logs = new TestFolder({ connected: false })
    logs.nextPick = 'cancelled'
    renderApp('/app/tutorial', syncServices(logs))
    await userEvent.click(await screen.findByRole('button', { name: 'Step 3 of 6' }))
    await userEvent.click(screen.getByRole('button', { name: 'Connect the MTGA folder' }))
    await waitFor(() => expect(screen.getByTestId('tutorial-connect-note')).toHaveTextContent('No folder chosen'))
    expect(screen.queryByRole('button', { name: 'Continue' })).not.toBeInTheDocument()
  })

  it('the title takes focus when the step changes, not when the page opens', async () => {
    renderApp('/app/tutorial')
    const first = await screen.findByRole('heading', { level: 1, name: 'Welcome to Arena Coach' })
    expect(first).not.toHaveFocus()
    await userEvent.click(screen.getByRole('button', { name: 'Next' }))
    expect(screen.getByRole('heading', { level: 1, name: 'Turn on Detailed Logs in Arena' })).toHaveFocus()
  })
})

describe('copy that needs the backend stays behind CONFIG.accountSync', () => {
  it('is off for now', () => {
    expect(CONFIG.accountSync).toBe(false)
  })

  it('the tutorial says the stats stay in this browser, and that plans and Coach are stand-ins', async () => {
    renderApp('/app/tutorial')
    const page = await screen.findByRole('region', { name: 'Setup tutorial' })
    expect(page).toHaveTextContent(STAYS_IN_BROWSER)
    expect(page).not.toHaveTextContent(/any device/)
    expect(page).toHaveTextContent(/plans, ads and the Coach are stand-ins/)
    await userEvent.click(screen.getByRole('button', { name: 'Step 4 of 6' }))
    expect(page).toHaveTextContent('Better data, better advice')
    expect(page).not.toHaveTextContent(/Coach answers/)
  })

  it('the phone’s checklist step and first-games line promise nothing across devices', () => {
    const off = firstSyncSteps({ phone: true })[0]
    expect(off.fix).toContain(STAYS_IN_BROWSER)
    expect(off.fix).not.toMatch(/arenacoach\.io|sign in/)
    expect(FIRST_GAMES.phone).toBe(STAYS_IN_BROWSER)
    // With accounts that sync, the live app's words.
    expect(firstSyncSteps({ phone: true, accountSync: true })[0].fix).toContain('sign in with this account')
  })
})

describe('layering: shared components know nothing of features', () => {
  it('nothing in src/components imports from src/features', () => {
    const dir = join(__dirname, '../../components')
    const hits = readdirSync(dir, { recursive: true, encoding: 'utf8' })
      .filter((f) => /\.tsx?$/.test(f))
      .filter((f) => /from '(\.\.\/)+features\//.test(readFileSync(join(dir, f), 'utf8')))
    expect(hits).toEqual([])
  })

  it('a page header has no Sync of its own; the app shell’s top bar has it', async () => {
    const services = createFakeServices({ stepMs: 0, delayMs: 0 })
    const alone = render(<ServicesProvider services={services}><PageHeader title="Alone" /></ServicesProvider>)
    expect(screen.queryByRole('button', { name: 'Sync' })).not.toBeInTheDocument()
    alone.unmount()
    renderApp('/app/export')
    expect(document.querySelector('.topbar')).toContainElement(await screen.findByTestId('topbar-sync'))
    expect(document.querySelector('.phead')!.querySelector('[data-testid="topbar-sync"]')).toBeNull()
  })

  it('a shared public profile has no Sync', async () => {
    renderApp('/app/u/nobody')
    await screen.findByRole('heading', { level: 1, name: 'Not shared' })
    expect(screen.queryByRole('button', { name: 'Sync' })).not.toBeInTheDocument()
  })
})

describe('small things', () => {
  it('a saved "Synced from" with the wrong shapes is ignored', () => {
    const make = () => new LogSyncService(new InMemoryLogSource(), new InMemoryCardService(), new InMemoryDeckRepository([], []), { minStepMs: 0 })
    const at = new Date().toISOString()
    for (const bad of [{ at: 'yesterday-ish', logs: 1 }, { at, logs: 'many' }, { at, logs: 1, tag: { evil: true } }, { at, logs: 1, id: 7 }, [at], 'x']) {
      localStorage.setItem('acl-synced-from', JSON.stringify(bad))
      expect(make().syncedFrom, JSON.stringify(bad)).toBeNull()
    }
    localStorage.setItem('acl-synced-from', JSON.stringify({ at, logs: 2, tag: 'Name#1' }))
    expect(make().syncedFrom).toEqual({ at, logs: 2, tag: 'Name#1' })
  })

  it('"Synced from" names the Arena account only over the player’s own games, not the demo', async () => {
    const services = syncServices(new TestFolder())
    await act(async () => {
      await services.sync.sync()
    })
    act(() => services.decks.setSource('demo'))
    renderApp('/app/settings', services)
    const panel = await screen.findByRole('region', { name: 'Synced from' })
    expect(within(panel).queryByText('Arena tag')).not.toBeInTheDocument()
    expect(within(panel).queryByText('Wizards account ID')).not.toBeInTheDocument()
    expect(panel).not.toHaveTextContent('TestPlayer#12345')
    act(() => services.decks.setSource('player'))
    expect(within(panel).getByText('Arena tag').nextElementSibling).toHaveTextContent('TestPlayer#12345')
  })

  it('the "Allow on every visit" tip can be closed', async () => {
    const logs = new TestFolder()
    logs.asked = true
    renderApp('/app', syncServices(logs))
    await userEvent.click(await screen.findByRole('button', { name: 'Sync' }))
    expect(await screen.findByText(ALLOW_EVERY_VISIT_TIP)).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Close tip' }))
    expect(screen.queryByText(ALLOW_EVERY_VISIT_TIP)).not.toBeInTheDocument()
  })
})
