import { act, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it } from 'vitest'
import { setRealClock } from '../../core/clock'
import { createFakeServices } from '../../core/services/appServices'
import { InMemoryLogSource } from '../../core/services/logSource'
import { ALLOW_EVERY_VISIT_TIP } from '../../core/syncProblems'
import { renderApp } from '../../test/renderApp'
import { FULL_LOG, NO_DETAILED_LOG, TestFolder, syncServices } from '../../test/syncServices'

afterEach(() => {
  localStorage.clear()
  setRealClock(false)
})

const step = (id: string) => screen.getByTestId(`setup-step-${id}`)
const firstRun = <S extends { settings: { set(p: { showTutorial: boolean }): void } }>(s: S): S => {
  s.settings.set({ showTutorial: true })
  return s
}

describe('first-run tutorial', () => {
  it('opens by itself on a first visit, once: the next visit lands on the dashboard', async () => {
    const services = firstRun(createFakeServices({ stepMs: 0, delayMs: 0 }))
    const first = renderApp('/app', services)
    expect(await screen.findByRole('heading', { level: 1, name: 'Welcome to Arena Coach' })).toBeInTheDocument()
    expect(screen.getByText('Welcome · 1 of 6')).toBeInTheDocument()
    expect(services.settings.get().showTutorial).toBe(false)
    first.unmount()
    renderApp('/app', services)
    expect(await screen.findByRole('heading', { level: 1, name: 'Dashboard' })).toBeInTheDocument()
  })

  it('never covers a shared public profile', async () => {
    const services = firstRun(createFakeServices({ stepMs: 0, delayMs: 0 }))
    renderApp('/app/u/nobody', services)
    expect(await screen.findByRole('heading', { level: 1, name: 'Not shared' })).toBeInTheDocument()
    expect(services.settings.get().showTutorial).toBe(true)
  })

  it('has six steps with Next, Back and a dot per step; Skip goes to the dashboard', async () => {
    renderApp('/app/tutorial')
    const titles = ['Welcome to Arena Coach', 'Turn on Detailed Logs in Arena', 'Connect Arena’s game log', 'What you’ll see', 'Reading tips', 'You’re ready']
    for (const [i, title] of titles.entries()) {
      expect(await screen.findByRole('heading', { level: 1, name: title })).toBeInTheDocument()
      expect(screen.getByText(`Welcome · ${i + 1} of 6`)).toBeInTheDocument()
      if (i < 5) await userEvent.click(screen.getByRole('button', { name: 'Next' }))
    }
    // The last step has no Next and no Skip.
    expect(screen.queryByRole('button', { name: 'Next' })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Skip' })).not.toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Back' }))
    expect(screen.getByRole('heading', { level: 1, name: 'Reading tips' })).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Step 1 of 6' }))
    expect(screen.getByRole('heading', { level: 1, name: 'Welcome to Arena Coach' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Step 1 of 6' })).toHaveAttribute('aria-current', 'step')
    expect(screen.queryByRole('button', { name: 'Back' })).not.toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Skip' }))
    expect(await screen.findByRole('heading', { level: 1, name: 'Dashboard' })).toBeInTheDocument()
  })

  it('says what each step is for, in the live app’s words', async () => {
    renderApp('/app/tutorial')
    expect(await screen.findByText('Syncing works on a PC or Mac only')).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Step 2 of 6' }))
    expect(screen.getByText('Turn on “Detailed Logs (Plugin Support)”.')).toBeInTheDocument()
    expect(screen.getByRole('img', { name: /Arena’s Options › Account, with Detailed Logs \(Plugin Support\) ticked/ })).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Step 4 of 6' }))
    expect(screen.getByRole('list', { name: 'What Arena Coach tracks' }).children).toHaveLength(12)
    expect(screen.getByText('Better data, better advice')).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Step 5 of 6' }))
    const example = screen.getByRole('button', { name: /Add a land/ })
    expect(example).toHaveAttribute('aria-expanded', 'false')
    await userEvent.click(example)
    expect(screen.getByText(/this opens the Mana section for that deck/)).toBeInTheDocument()
  })

  it('step 3 connects the folder there and reports what the first sync found', async () => {
    const logs = new TestFolder({ connected: false })
    const services = syncServices(logs)
    services.settings.set({ autoSync: false })
    renderApp('/app/tutorial', services)
    await userEvent.click(await screen.findByRole('button', { name: 'Step 3 of 6' }))
    expect(screen.getByText(/Connect the MTGA folder once\. After that, new games sync by themselves/)).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Connect the MTGA folder' }))
    const note = await screen.findByTestId('tutorial-connect-note')
    await waitFor(() => expect(note).toHaveTextContent('Found 3 matches. You’re all set.'))
    expect(note).toHaveTextContent('Auto-sync is now on.')
    expect(screen.getByText('Connected: MTGA Logs')).toBeInTheDocument()
    expect(services.settings.get().autoSync).toBe(true)
  })

  it('step 3 says so when no folder was chosen, and when the folder has no log yet', async () => {
    const logs = new TestFolder({ connected: false })
    logs.nextPick = 'cancelled'
    renderApp('/app/tutorial', syncServices(logs))
    await userEvent.click(await screen.findByRole('button', { name: 'Step 3 of 6' }))
    await userEvent.click(screen.getByRole('button', { name: 'Connect the MTGA folder' }))
    expect(await screen.findByTestId('tutorial-connect-note')).toHaveTextContent('No folder chosen. Press Connect and pick the MTGA folder (you can paste the path above).')
    logs.nextPick = 'no-log'
    await userEvent.click(screen.getByRole('button', { name: 'Connect the MTGA folder' }))
    await waitFor(() => expect(screen.getByTestId('tutorial-connect-note')).toHaveTextContent('Arena hasn’t written a game log there yet'))
  })

  it('step 3 in a browser that can’t connect a folder offers the upload, with where the log is', async () => {
    renderApp('/app/tutorial', syncServices(new InMemoryLogSource()))
    await userEvent.click(await screen.findByRole('button', { name: 'Step 3 of 6' }))
    expect(screen.getByText('This browser can’t connect a folder. After you play, upload Arena’s game log (Player.log).')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Upload log' })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Connect the MTGA folder' })).not.toBeInTheDocument()
    expect(screen.getByText('Tip: Chrome or Edge can connect the folder and sync by themselves.')).toBeInTheDocument()
  })

  it('the last step shows where setup stands and goes to the dashboard', async () => {
    const services = syncServices(new TestFolder(), { player: true })
    renderApp('/app/tutorial', services)
    await userEvent.click(await screen.findByRole('button', { name: 'Step 6 of 6' }))
    expect(screen.getByText('Play a game in Arena. It shows up on your dashboard when the match ends.')).toBeInTheDocument()
    expect(step('folder')).toHaveAttribute('data-state', 'done')
    expect(step('detailed')).toHaveAttribute('data-state', 'current')
    expect(screen.getByText('You can replay this from Settings › Show setup tutorial.')).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Go to my dashboard' }))
    expect(await screen.findByRole('heading', { level: 1, name: 'Dashboard' })).toBeInTheDocument()
  })

  it('resetting data in Settings does not bring it back', async () => {
    const services = createFakeServices({ stepMs: 0, delayMs: 0 })
    renderApp('/app/settings', services)
    await userEvent.click(await screen.findByRole('button', { name: /reset lab data/i }))
    await userEvent.click(screen.getByRole('button', { name: /yes, reset/i }))
    expect(await screen.findByText('Lab data reset.')).toBeInTheDocument()
    expect(services.settings.get().showTutorial).toBe(false)
    expect(screen.getByRole('heading', { level: 1, name: 'Settings' })).toBeInTheDocument()
  })

  it('can be opened again from Settings', async () => {
    renderApp('/app/settings')
    await userEvent.click(await screen.findByRole('link', { name: 'Show setup tutorial' }))
    expect(await screen.findByRole('heading', { level: 1, name: 'Welcome to Arena Coach' })).toBeInTheDocument()
  })
})

describe('first-sync checklist on the empty dashboard', () => {
  it('nothing connected: the computer is done and connecting the folder is next, with its fix and button', async () => {
    renderApp('/app', syncServices(new TestFolder({ connected: false }), { player: true }))
    const list = await screen.findByTestId('first-sync-checklist')
    expect(within(list).getByRole('heading', { name: 'Get your first games in' })).toBeInTheDocument()
    expect(screen.getByTestId('first-sync-count')).toHaveTextContent('1 of 4')
    expect(step('computer')).toHaveAttribute('data-state', 'done')
    expect(step('folder')).toHaveAttribute('data-state', 'current')
    expect(step('folder')).toHaveTextContent('paste the path into the address bar')
    expect(within(step('folder')).getByRole('button', { name: 'Connect log folder' })).toBeInTheDocument()
    expect(step('games')).toHaveAttribute('data-state', 'todo')
    expect(within(list).getByRole('button', { name: 'Upload log instead' })).toBeInTheDocument()
  })

  it('"Connect log folder" picks the folder and syncs: the games arrive and "Sync is working" shows once, until Got it', async () => {
    const logs = new TestFolder({ connected: false })
    const services = syncServices(logs, { player: true })
    const view = renderApp('/app', services)
    await userEvent.click(within(await screen.findByTestId('setup-step-folder')).getByRole('button', { name: 'Connect log folder' }))
    const card = await screen.findByTestId('first-sync-success')
    expect(card).toHaveTextContent('Sync is working. Your first games are in.')
    const games = within(card).getByRole('list', { name: 'Your latest games' })
    expect(games.children.length).toBeGreaterThan(0)
    expect(games.children.length).toBeLessThanOrEqual(3)
    expect(games).toHaveTextContent(/Win|Loss|Draw/)
    expect(games).toHaveTextContent('vs Opponent One')
    expect(screen.queryByTestId('first-sync-checklist')).not.toBeInTheDocument()
    // Still there on the next visit, until put away.
    view.unmount()
    renderApp('/app', services)
    await userEvent.click(within(await screen.findByTestId('first-sync-success')).getByRole('button', { name: 'Got it' }))
    expect(screen.queryByTestId('first-sync-success')).not.toBeInTheDocument()
    expect(services.settings.get().firstSyncPending).toBe(false)
  })

  it('a player whose games were already in never sees the "Sync is working" card', async () => {
    const services = syncServices(new TestFolder())
    await act(async () => {
      await services.sync.sync()
    })
    renderApp('/app', services)
    expect(await screen.findByText(/Your games from Arena/)).toBeInTheDocument()
    expect(screen.queryByTestId('first-sync-success')).not.toBeInTheDocument()
  })

  it('a folder with no Player.log: the log step is failed, with what to check', async () => {
    renderApp('/app', syncServices(new TestFolder({ state: 'no-log' }), { player: true }))
    await screen.findByTestId('first-sync-checklist')
    expect(step('folder')).toHaveAttribute('data-state', 'done')
    expect(step('log')).toHaveAttribute('data-state', 'failed')
    expect(step('log')).toHaveTextContent('There’s no Player.log in “MTGA Logs” yet.')
    expect(step('log')).toHaveTextContent('Open Arena once so it writes the log.')
    expect(within(step('log')).getByRole('button', { name: 'Connect log folder' })).toBeInTheDocument()
  })

  it('Detailed Logs off: that step is failed with the exact steps; Check again reads the log again', async () => {
    const logs = new TestFolder({ text: NO_DETAILED_LOG })
    const services = syncServices(logs, { player: true })
    await act(async () => {
      await services.sync.sync()
    })
    renderApp('/app', services)
    await screen.findByTestId('first-sync-checklist')
    expect(step('log')).toHaveAttribute('data-state', 'done')
    expect(step('detailed')).toHaveAttribute('data-state', 'failed')
    expect(step('detailed')).toHaveTextContent('Tick “Detailed Logs (Plugin Support)”')
    // Arena restarted with Detailed Logs on and a game played.
    logs.useFiles([{ name: 'Player.log', text: FULL_LOG }])
    await userEvent.click(within(step('detailed')).getByRole('button', { name: 'Check again' }))
    expect(await screen.findByTestId('first-sync-success')).toBeInTheDocument()
  })

  it('a folder Chrome wants "Allow" for again: Reconnect asks from the click', async () => {
    const logs = new TestFolder()
    logs.failWith = { kind: 'needs-permission' }
    const services = syncServices(logs, { player: true })
    await act(async () => {
      await services.sync.syncQuietly()
    })
    renderApp('/app', services)
    await screen.findByTestId('first-sync-checklist')
    expect(step('folder')).toHaveAttribute('data-state', 'failed')
    expect(step('folder')).toHaveTextContent('Chrome needs your OK again for “MTGA Logs”')
    logs.failWith = null
    await userEvent.click(within(step('folder')).getByRole('button', { name: 'Reconnect' }))
    expect(await screen.findByTestId('first-sync-success')).toBeInTheDocument()
    expect(logs.picks).toHaveLength(0)
  })

  it('"Show me how" opens the setup steps', async () => {
    renderApp('/app', syncServices(new TestFolder({ connected: false }), { player: true }))
    const list = await screen.findByTestId('first-sync-checklist')
    await userEvent.click(within(list).getByRole('button', { name: 'Show me how' }))
    const how = screen.getByRole('region', { name: 'Set up sync' })
    expect(how).toHaveTextContent('How you’ll know it worked')
    expect(within(how).getByRole('region', { name: 'Find the MTGA folder' })).toBeInTheDocument()
  })

  it('demo data shows neither the checklist nor the card', async () => {
    renderApp('/app')
    expect(await screen.findByRole('heading', { name: 'Monthly win rate' })).toBeInTheDocument()
    expect(screen.queryByTestId('first-sync-checklist')).not.toBeInTheDocument()
    expect(screen.queryByTestId('first-sync-success')).not.toBeInTheDocument()
  })
})

describe('Sync in the top bar, on every section', () => {
  const PAGES = ['/app/decks/ember-rush', '/app/analysis', '/app/coach', '/app/constructed', '/app/brawl', '/app/limited', '/app/ladders', '/app/overlay', '/app/export', '/app/settings']

  it.each(PAGES)('%s has the Sync button with the last-sync line', async (path) => {
    renderApp(path, syncServices(new TestFolder()))
    const sync = await screen.findByTestId('topbar-sync')
    expect(within(sync).getByRole('button', { name: 'Sync' })).toBeInTheDocument()
    expect(within(sync).getByTestId('sync-summary')).toHaveTextContent('Never synced')
  })

  it('the dashboard has that one Sync too, and none of its own', async () => {
    renderApp('/app', syncServices(new TestFolder()))
    await screen.findByRole('heading', { level: 1, name: 'Dashboard' })
    expect(screen.getAllByRole('button', { name: 'Sync' })).toHaveLength(1)
    expect(within(screen.getByTestId('topbar-sync')).getByRole('button', { name: 'Sync' })).toBeInTheDocument()
  })

  it('pressing it on another page syncs there and says what arrived', async () => {
    const services = syncServices(new TestFolder())
    renderApp('/app/settings', services)
    const sync = await screen.findByTestId('topbar-sync')
    await userEvent.click(within(sync).getByRole('button', { name: 'Sync' }))
    await waitFor(() => expect(within(sync).getByRole('status')).toHaveTextContent('Synced · 3 new games'))
    // When it was is in the details the status opens.
    await userEvent.click(within(sync).getByRole('button', { name: /sync details/i }))
    expect(screen.getByTestId('sync-last')).toHaveTextContent('Synced just now')
    expect(services.decks.source()).toBe('player')
  })

  it('carries the standing warning to every page', async () => {
    renderApp('/app/coach', syncServices(new TestFolder({ state: 'no-log' })))
    expect(await screen.findByTestId('autosync-warn')).toHaveTextContent('No Player.log in “MTGA Logs”')
  })

  it('a sync problem found on another page is explained there, with its fixes', async () => {
    renderApp('/app/settings', syncServices(new TestFolder({ state: 'stuck' })))
    await userEvent.click(within(await screen.findByTestId('topbar-sync')).getByRole('button', { name: 'Sync' }))
    const note = await screen.findByTestId('shell-sync-note')
    expect(note).toHaveTextContent('Chrome isn’t answering about your log folder')
    expect(within(note).getByRole('button', { name: 'Pick the folder again' })).toBeInTheDocument()
  })
})

describe('a blocked folder, and the "Allow on every visit" tip', () => {
  it('blocked reads differently from "needs one click", and offers picking the folder again', async () => {
    const logs = new TestFolder()
    logs.failWith = { kind: 'denied' }
    renderApp('/app', syncServices(logs))
    await userEvent.click(await screen.findByRole('button', { name: 'Sync' }))
    const alert = await screen.findByRole('alert')
    expect(alert).toHaveTextContent('Couldn’t open your saved log location')
    expect(alert).not.toHaveTextContent('needs one click')
    expect(within(alert).getByRole('button', { name: 'Pick the folder again' })).toBeInTheDocument()
    expect(screen.getByTestId('autosync-warn')).toHaveTextContent('Chrome has blocked “MTGA Logs”')
  })

  it('needs one click still says so', async () => {
    const logs = new TestFolder()
    logs.failWith = { kind: 'needs-permission' }
    renderApp('/app', syncServices(logs))
    await userEvent.click(await screen.findByRole('button', { name: 'Sync' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('needs one click')
  })

  it('after the browser asked and the player allowed, the tip shows once', async () => {
    const logs = new TestFolder()
    logs.asked = true
    renderApp('/app', syncServices(logs))
    await userEvent.click(await screen.findByRole('button', { name: 'Sync' }))
    expect(await screen.findByText(ALLOW_EVERY_VISIT_TIP)).toBeInTheDocument()
    logs.asked = true
    await userEvent.click(screen.getByRole('button', { name: 'Sync' }))
    await waitFor(() => expect(screen.queryByText(ALLOW_EVERY_VISIT_TIP)).not.toBeInTheDocument())
  })
})

describe('"Synced from" in Settings', () => {
  it('before any sync: says what will show', async () => {
    renderApp('/app/settings', syncServices(new TestFolder()))
    const panel = await screen.findByRole('region', { name: 'Nothing synced yet' })
    expect(panel).toHaveTextContent('After your first sync you’ll see the Arena tag')
  })

  it('after a sync: the Arena tag from the log, where and when it was read, and what is saved', async () => {
    const services = syncServices(new TestFolder())
    await act(async () => {
      await services.sync.sync()
    })
    renderApp('/app/settings', services)
    const panel = await screen.findByRole('region', { name: 'Synced from' })
    expect(within(panel).getByText('Arena tag').nextElementSibling).toHaveTextContent('TestPlayer#12345')
    expect(within(panel).getByText('Captured on').nextElementSibling).toHaveTextContent('This browser · just now · 1 log file')
    expect(within(panel).getByText('Saved in this browser').nextElementSibling).toHaveTextContent(/3 matches · \d+ decks?/)
  })

  it('a name from the log is cleaned before it is shown, and a log with no login says so', async () => {
    const services = syncServices(new TestFolder())
    await act(async () => {
      await services.sync.sync()
    })
    services.sync.syncedFrom = { ...services.sync.syncedFrom!, tag: 'Evil\u0007Name#1' }
    const view = renderApp('/app/settings', services)
    expect(within(await screen.findByRole('region', { name: 'Synced from' })).getByText('Arena tag').nextElementSibling).toHaveTextContent('EvilName#1')
    view.unmount()
    services.sync.syncedFrom = { ...services.sync.syncedFrom!, tag: undefined }
    renderApp('/app/settings', services)
    expect(within(await screen.findByRole('region', { name: 'Synced from' })).getByText('Arena tag').nextElementSibling).toHaveTextContent('Unknown (no login in this log)')
  })

  it('the demo’s pretend Sync has no such panel', async () => {
    renderApp('/app/settings')
    await screen.findByRole('heading', { level: 1, name: 'Settings' })
    expect(screen.queryByRole('region', { name: /synced/i })).not.toBeInTheDocument()
  })
})
