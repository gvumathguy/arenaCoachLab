import { act, render, screen, waitFor, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import { AppRoutes } from '../../../routes'
import { ServicesProvider, type AppServices } from '../../../core/services/appServices'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { SessionGuard } from '../../../core/services/backend/sessionGuard'
import { renderApp } from '../../../test/renderApp'
import { DraftWatch } from '../../../core/services/draftWatch'
import { doneLine, gameStart, gameState, packLine, popServices, renderWithDraft, sceneLine } from './popTestKit'
import { POPOUT_SIZE_KEY } from './PopoutProvider'
import { copyStyles } from './copyStyles'
import { BundledCardFactsService } from '../../../core/services/cardFactsService'

/** A stand-in for the Document Picture-in-Picture window: its own document, events, and the tab's timers. */
function fakePip(w = 360, h = 560) {
  const doc = document.implementation.createHTMLDocument('pip')
  const events = new EventTarget()
  const win = {
    document: doc,
    innerWidth: w,
    innerHeight: h,
    addEventListener: events.addEventListener.bind(events),
    removeEventListener: events.removeEventListener.bind(events),
    dispatchEvent: events.dispatchEvent.bind(events),
    setInterval: window.setInterval.bind(window),
    clearInterval: window.clearInterval.bind(window),
    setTimeout: window.setTimeout.bind(window),
    clearTimeout: window.clearTimeout.bind(window),
    matchMedia: (q: string) => ({ matches: false, media: q, addEventListener() {}, removeEventListener() {} }),
    focus() {},
    closed: false,
    close() {
      win.closed = true
      events.dispatchEvent(new Event('pagehide'))
    },
  }
  return win
}

function stubPip(win = fakePip(), fail = false, gate?: Promise<void>) {
  const requests: { width: number; height: number }[] = []
  Object.defineProperty(window, 'documentPictureInPicture', {
    configurable: true,
    value: {
      requestWindow: async (o: { width: number; height: number }) => {
        requests.push(o)
        if (gate) await gate
        if (fail) throw new DOMException('no', 'NotAllowedError')
        return win
      },
    },
  })
  return { win, requests }
}

const appTree = (svc: AppServices, path = '/app/overlay') => (
  <ServicesProvider services={svc}>
    <MemoryRouter initialEntries={[path]}>
      <AppRoutes />
    </MemoryRouter>
  </ServicesProvider>
)

afterEach(() => {
  delete (window as unknown as Record<string, unknown>).documentPictureInPicture
  localStorage.clear()
  document.head.querySelectorAll('style[data-test]').forEach((n) => n.remove())
})

describe('pop-out window', () => {
  it('opens a 360×560 window, copies styles and theme, portals the panel, and cleans up on pagehide', async () => {
    const user = userEvent.setup()
    const style = document.createElement('style')
    style.dataset.test = '1'
    style.textContent = '.pop-test { color: red; }'
    document.head.append(style)
    const { win, requests } = stubPip()
    renderApp('/app/overlay', popServices([packLine([2, 3, 5, 6], 1, 2, [1])]))
    await user.click(await screen.findByRole('button', { name: 'Pop out' }))
    expect(requests).toEqual([{ width: 360, height: 560 }])
    expect([...win.document.querySelectorAll('style')].some((s) => s.textContent?.includes('.pop-test'))).toBe(true)
    expect(win.document.documentElement.dataset.theme).toBe('dark')
    expect(win.document.title).toBe('Arena Coach · Draft')
    expect(win.document.body.className).toBe('pop-body')
    // The detached test document has no window for role queries; look at its markup instead.
    await waitFor(() => expect(win.document.querySelector('main[aria-label="Draft pop-up"]')?.textContent).toContain('Best overall'))
    expect(screen.getByText('The overlay is open in its own window.')).toBeInTheDocument()
    // A second click does nothing; there is no Pop out button while open.
    expect(screen.queryByRole('button', { name: 'Pop out' })).toBeNull()
    // Resized, then closed from its own ×.
    win.innerWidth = 999
    win.innerHeight = 300
    win.dispatchEvent(new Event('resize'))
    await act(async () => win.close())
    expect(win.document.body.querySelector('main')).toBeNull()
    expect(JSON.parse(localStorage.getItem(POPOUT_SIZE_KEY)!)).toEqual({ w: 999, h: 300 })
    // Closed mid-draft: the event is still on, so the button offers to pick it up again (live: "Reopen overlay").
    expect(await screen.findByRole('button', { name: 'Reopen pop-up' })).toBeInTheDocument()
  })

  it('counts clicks and key presses in the pop-up, and new draft lines, as activity (the day-idle sign-out)', async () => {
    const user = userEvent.setup()
    const { win } = stubPip()
    const services = popServices([packLine([2, 3, 5, 6], 1, 2, [1])])
    const touched = vi.fn()
    services.session = { touched } as unknown as SessionGuard
    renderApp('/app/overlay', services)
    await user.click(await screen.findByRole('button', { name: 'Pop out' }))
    await waitFor(() => expect(win.document.querySelector('main[aria-label="Draft pop-up"]')?.textContent).toContain('Best overall'))
    // The draft's lines were read: activity.
    expect(touched).toHaveBeenCalled()
    touched.mockClear()
    win.dispatchEvent(new Event('pointerdown'))
    win.dispatchEvent(new Event('keydown'))
    expect(touched).toHaveBeenCalledTimes(2)
    await act(async () => win.close())
    touched.mockClear()
    win.dispatchEvent(new Event('pointerdown'))
    expect(touched).not.toHaveBeenCalled()
  })

  it('reuses the saved size, clamped to 300–480 × 420–720', async () => {
    const user = userEvent.setup()
    localStorage.setItem(POPOUT_SIZE_KEY, JSON.stringify({ w: 999, h: 300 }))
    const { requests } = stubPip()
    renderApp('/app/overlay', popServices([packLine([2, 3], 1, 1, [])]))
    await user.click(await screen.findByRole('button', { name: 'Pop out' }))
    expect(requests).toEqual([{ width: 480, height: 420 }])
  })

  it('Close pop-up closes the window', async () => {
    const user = userEvent.setup()
    const { win } = stubPip()
    renderApp('/app/overlay', popServices([packLine([2, 3], 1, 1, [])]))
    await user.click(await screen.findByRole('button', { name: 'Pop out' }))
    await user.click(await screen.findByRole('button', { name: 'Close pop-up' }))
    expect(win.closed).toBe(true)
    expect(await screen.findByRole('button', { name: 'Reopen pop-up' })).toBeInTheDocument()
  })

  it('says so when the browser refuses, and keeps the page overlay', async () => {
    const user = userEvent.setup()
    stubPip(fakePip(), true)
    renderApp('/app/overlay', popServices([packLine([2, 3], 1, 1, [])]))
    await user.click(await screen.findByRole('button', { name: 'Pop out' }))
    expect(await screen.findByText('The browser didn’t open the pop-up. Try the button again.')).toBeInTheDocument()
  })

  it('without the API: no Pop out button, a one-line note, and the page overlay as before', async () => {
    renderApp('/app/overlay', popServices([packLine([2, 3], 1, 1, [])]))
    expect(await screen.findByText(/Pop-out needs Chrome or Edge on a computer/)).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Pop out' })).toBeNull()
  })

  it('the draft-start banner offers Pop out first, and dismisses itself', async () => {
    const user = userEvent.setup()
    const { requests } = stubPip()
    const base = popServices([packLine([2, 3], 1, 1, [])])
    const svc = { ...base, draftWatch: new DraftWatch(base.logs, 60_000) }
    renderApp('/app', svc)
    const region = await screen.findByRole('region', { name: 'Draft started' })
    const buttons = within(region).getAllByRole('button')
    expect(buttons[0]).toHaveAccessibleName('Pop out')
    await user.click(buttons[0])
    expect(requests).toHaveLength(1)
    expect(svc.draftWatch.started).toBeNull()
    expect(screen.queryByRole('heading', { level: 1, name: 'Limited overlay' })).toBeNull()
  })

  it('the banner shows only Open overlay where pop-out is unsupported', async () => {
    const base = popServices([packLine([2, 3], 1, 1, [])])
    renderApp('/app', { ...base, draftWatch: new DraftWatch(base.logs, 60_000) })
    const region = await screen.findByRole('region', { name: 'Draft started' })
    expect(within(region).queryByRole('button', { name: 'Pop out' })).toBeNull()
    expect(within(region).getByRole('button', { name: 'Open overlay' })).toBeInTheDocument()
  })
})

describe('pop-out window edge cases', () => {
  it('closes a window that arrives after the Lab unmounted', async () => {
    const user = userEvent.setup()
    let open!: () => void
    const { win } = stubPip(fakePip(), false, new Promise<void>((r) => { open = r }))
    const { unmount } = render(appTree(popServices([packLine([2, 3], 1, 1, [])])))
    await user.click(await screen.findByRole('button', { name: 'Pop out' }))
    unmount()
    await act(async () => { open(); await Promise.resolve() })
    await waitFor(() => expect(win.closed).toBe(true))
    expect(win.document.body.querySelector('main')).toBeNull()
  })

  it('saves the last size seen while open, not the size at pagehide', async () => {
    const user = userEvent.setup()
    const { win } = stubPip()
    renderApp('/app/overlay', popServices([packLine([2, 3], 1, 1, [])]))
    await user.click(await screen.findByRole('button', { name: 'Pop out' }))
    await screen.findByText('The overlay is open in its own window.')
    win.innerWidth = 410
    win.innerHeight = 600
    win.dispatchEvent(new Event('resize'))
    // A closing window can report 0×0.
    win.innerWidth = 0
    win.innerHeight = 0
    await act(async () => win.close())
    expect(JSON.parse(localStorage.getItem(POPOUT_SIZE_KEY)!)).toEqual({ w: 410, h: 600 })
  })

  it('keeps reading with a new log source while the pop-up holds the old one', async () => {
    const user = userEvent.setup()
    stubPip()
    const a = popServices([packLine([2, 3], 1, 1, [])])
    const { rerender } = render(appTree(a))
    await user.click(await screen.findByRole('button', { name: 'Pop out' }))
    await screen.findByText('The overlay is open in its own window.')
    const b = popServices([packLine([2, 3], 1, 1, [])])
    let reads = 0
    // The overlay follows the log with `tail` (only what Arena added), never a whole read.
    const tail = b.logs.tail.bind(b.logs)
    b.logs.tail = (reader, o) => { if (reader === 'overlay') reads++; return tail(reader, o) }
    rerender(appTree(b))
    await waitFor(() => expect(reads).toBeGreaterThan(0))
  })

  it('the banner stays when the browser refuses the pop-up', async () => {
    const user = userEvent.setup()
    stubPip(fakePip(), true)
    const base = popServices([packLine([2, 3], 1, 1, [])])
    const svc = { ...base, draftWatch: new DraftWatch(base.logs, 60_000) }
    renderApp('/app', svc)
    const region = await screen.findByRole('region', { name: 'Draft started' })
    await user.click(within(region).getByRole('button', { name: 'Pop out' }))
    await waitFor(() => expect(svc.draftWatch.started).not.toBeNull())
    expect(screen.getByRole('region', { name: 'Draft started' })).toBeInTheDocument()
  })
})

describe('copyStyles', () => {
  it('writes readable sheets as <style> and cross-origin ones as <link>, plus preconnects', () => {
    const from = document.implementation.createHTMLDocument('a')
    const to = document.implementation.createHTMLDocument('b')
    from.head.innerHTML = '<link rel="preconnect" href="https://fonts.googleapis.com">'
    const readable = { href: null, cssRules: [{ cssText: '.x { color: blue; }' }] }
    const crossOrigin = { href: 'https://fonts.googleapis.com/css2?family=Urbanist', get cssRules(): CSSRuleList { throw new DOMException('cross-origin', 'SecurityError') } }
    const sheets = [readable, crossOrigin] as unknown as StyleSheetList
    copyStyles(from, to, sheets)
    expect(to.head.querySelector('style')?.textContent).toContain('.x')
    expect(to.head.querySelector('link[rel="stylesheet"]')?.getAttribute('href')).toBe('https://fonts.googleapis.com/css2?family=Urbanist')
    expect(to.head.querySelector('link[rel="preconnect"]')).not.toBeNull()
  })
})

// The pop-up through a Limited event's games (live: overlay_controller.dart): the tracker in the
// window, and the two fades. The log is looked at once a second.
describe('pop-out window during the event’s games', () => {
  const soon = { timeout: 3000 }
  const text = (...lines: string[]) => lines.join('\n') + '\n'
  const main = (win: ReturnType<typeof fakePip>) => win.document.querySelector('main[aria-label="Draft pop-up"]')
  /** A window whose user asked for reduced motion: a fade closes it at once. */
  const stillPip = () => {
    const win = fakePip()
    win.matchMedia = (q: string) => ({ matches: true, media: q, addEventListener() {}, removeEventListener() {} })
    return win
  }

  it('tracker off: the window fades when the event’s first match starts, then closes; Reopen during the match shows the tracker', async () => {
    const user = userEvent.setup()
    const { win } = stubPip(stillPip())
    const svc = popServices([packLine([1, 2], 1, 1, []), doneLine([1, 5, 2])])
    renderApp('/app/overlay', svc)
    await user.click(await screen.findByRole('button', { name: 'Pop out' }))
    await waitFor(() => expect(main(win)?.textContent).toContain('Draft complete'))
    await act(async () => svc.logs.append(text(...gameStart())))
    await waitFor(() => expect(win.closed).toBe(true), soon)
    // The page offers the pop-up again; opened during the match, it tracks.
    const again = stubPip()
    await user.click(await screen.findByRole('button', { name: 'Reopen pop-up' }))
    await waitFor(() => expect(main(again.win)?.textContent).toContain('5 of 6 cards left'), soon)
    expect(main(again.win)?.textContent).toContain('Game 1')
    expect(again.win.closed).toBe(false)
  })

  it('the fade itself: the window keeps what it showed, marked as fading, until its timer closes it', async () => {
    const user = userEvent.setup()
    const { win } = stubPip()
    const svc = popServices([packLine([1, 2], 1, 1, []), doneLine([1, 5, 2])])
    renderApp('/app/overlay', svc)
    await user.click(await screen.findByRole('button', { name: 'Pop out' }))
    await waitFor(() => expect(main(win)?.textContent).toContain('Draft complete'))
    await act(async () => svc.logs.append(text(...gameStart())))
    await waitFor(() => expect(win.document.body.classList.contains('pop-fading')).toBe(true), soon)
    expect(win.closed).toBe(false)
    expect(main(win)?.textContent).toContain('Draft complete')
  })

  it('tracker on: the window stays through the games and fades when Arena goes back to its home screen', async () => {
    const user = userEvent.setup()
    const { win } = stubPip(stillPip())
    const svc = popServices([sceneLine('Draft'), packLine([1, 2], 1, 1, []), doneLine([1, 5, 2])], { keepTracker: true })
    renderApp('/app/overlay', svc)
    await user.click(await screen.findByRole('button', { name: 'Pop out' }))
    await waitFor(() => expect(main(win)?.textContent).toContain('Draft complete'))
    await act(async () => svc.logs.append(text(...gameStart())))
    await waitFor(() => expect(main(win)?.textContent).toContain('5 of 6 cards left'), soon)
    expect(win.closed).toBe(false)
    // The game ends and the player is back on the event page: still up.
    await act(async () => svc.logs.append(text(gameState(1, [], [], { stage: 'GameStage_GameOver' }), sceneLine('EventLanding'))))
    await waitFor(() => expect(main(win)?.textContent).toContain('Game 1 · over'), soon)
    expect(win.closed).toBe(false)
    await act(async () => svc.logs.append(text(sceneLine('Home'))))
    await waitFor(() => expect(win.closed).toBe(true), soon)
    // The event is over: nothing to reopen.
    expect(await screen.findByRole('button', { name: 'Pop out' })).toBeInTheDocument()
  })
})

describe('card facts downloads', () => {
  const counting = () => {
    const urls: string[] = []
    const facts = new BundledCardFactsService({
      fetch: async (u: string) => {
        urls.push(u)
        return new Response(JSON.stringify({ cards: {}, sets: [] }), { status: 200 })
      },
    })
    return { urls, facts }
  }

  it('a page with no draft fetches neither facts.json nor sets.json', async () => {
    const { urls, facts } = counting()
    renderApp('/app', { ...popServices(null), facts })
    await screen.findByRole('main')
    await act(async () => {
      await new Promise((r) => setTimeout(r, 20))
    })
    expect(urls).toEqual([])
  })

  it('a draft being read loads them', async () => {
    const { urls, facts } = counting()
    renderWithDraft({ ...popServices([packLine([1, 2], 1, 1, [])]), facts }, <span />)
    await waitFor(() => expect(urls.some((u) => u.endsWith('facts.json'))).toBe(true))
    expect(urls.some((u) => u.endsWith('sets.json'))).toBe(true)
  })
})
