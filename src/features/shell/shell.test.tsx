import { act, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it } from 'vitest'
import { FIXTURE_LADDERS } from '../../core/fixtures'
import { renderApp } from '../../test/renderApp'
import { NAV } from './nav'

const realMatchMedia = window.matchMedia
function phone() {
  window.matchMedia = (q: string) => ({ matches: q.includes('max-width'), media: q, onchange: null, addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {}, dispatchEvent: () => false }) as MediaQueryList
}
afterEach(() => { window.matchMedia = realMatchMedia })

describe('brand', () => {
  it('shows the Arena Coach mark in the top bar', async () => {
    renderApp('/app')
    const home = await screen.findByRole('link', { name: /arena coach home/i })
    expect(within(home).getByTestId('logo').tagName.toLowerCase()).toBe('svg')
    // C3: the card back (brass rim) with a steel card fanned behind it, no trend arrow.
    expect(within(home).getByTestId('logo').querySelector('[transform="rotate(-6) translate(-15 -42)"] [stroke="#d4b06a"]')).not.toBeNull()
    expect(within(home).getByTestId('logo').querySelector('polyline')).toBeNull()
  })
})

describe('theme toggle', () => {
  it('shows a moon in dark and a sun in light', async () => {
    renderApp('/app')
    const toggle = await screen.findByRole('button', { name: /switch to (light|dark) theme/i })
    const icons = () => [...toggle.querySelectorAll('[data-icon]')].map((el) => el.getAttribute('data-icon'))
    const start = icons()
    expect(start).toHaveLength(1)
    // Dark theme offers "Switch to light theme" and shows the moon.
    expect(start[0]).toBe(toggle.getAttribute('aria-label')!.includes('light') ? 'moon' : 'sun')
    const other = start[0] === 'moon' ? 'sun' : 'moon'
    await userEvent.click(toggle)
    await waitFor(() => expect(icons()).toEqual([other]))
    await userEvent.click(toggle)
    await waitFor(() => expect(icons()).toEqual(start))
  })
})

describe('section accent', () => {
  it.each([
    ['/app/decks/ember-rush', 'games'],
    ['/app/brawl', 'formats'],
    ['/app/brain', 'lab'],
  ])('tints the page by its sidebar group (%s)', async (path, group) => {
    renderApp(path)
    expect(await screen.findByRole('main')).toHaveAttribute('data-group', group)
  })
})

describe('navigation', () => {
  it('lists all 13 sections and marks the current one', async () => {
    renderApp('/app/analysis')
    const nav = await screen.findByRole('navigation', { name: /sections/i })
    expect(within(nav).getAllByRole('link')).toHaveLength(13)
    expect(within(nav).getByRole('link', { name: /analysis/i })).toHaveAttribute('aria-current', 'page')
    expect(NAV.filter((n) => !n.adminOnly).map((n) => n.label)).toEqual(['Dashboard', 'Decks', 'Ladders', 'Analysis', 'Constructed', 'Brawl', 'Limited', 'Coach', 'Overlay', 'Export', 'Settings', 'Tutorial', 'Brain'])
  })

  it('shows Admin only to admins', async () => {
    const { services } = renderApp('/app')
    const nav = await screen.findByRole('navigation', { name: /sections/i })
    expect(within(nav).queryByRole('link', { name: /admin/i })).toBeNull()
    await act(async () => { await services.auth.createAccount('admin@arenacoach.lab', 'longpassword') })
    expect(within(nav).getByRole('link', { name: /admin/i })).toBeInTheDocument()
  })

  const GROUPS = ['Your games', 'Formats', 'AI tools', 'Account', 'Lab']

  it('groups the sidebar like the real app', async () => {
    renderApp('/app')
    const nav = await screen.findByRole('navigation', { name: /sections/i })
    expect(within(nav).getAllByRole('heading').map((h) => h.textContent)).toEqual(GROUPS)
    const games = within(nav).getByRole('list', { name: 'Your games' })
    expect(within(games).getAllByRole('link').map((a) => a.textContent)).toEqual(['Dashboard', 'Decks', 'Ladders', 'Analysis'])
    expect(within(nav).getAllByRole('link')).toHaveLength(13)
  })

  it('groups the More sheet the same way', async () => {
    phone()
    renderApp('/app')
    const bar = await screen.findByRole('navigation', { name: /sections/i })
    await userEvent.click(within(bar).getByRole('button', { name: /more/i }))
    const sheet = await screen.findByRole('dialog', { name: /more sections/i })
    expect(within(sheet).getAllByRole('heading').map((h) => h.textContent)).toEqual(GROUPS)
    expect(within(sheet).getAllByRole('link')).toHaveLength(9)
    expect(within(within(sheet).getByRole('list', { name: 'Your games' })).getAllByRole('link').map((a) => a.textContent)).toEqual(['Ladders'])
  })

  it('on a phone shows four sections and More', async () => {
    phone()
    renderApp('/app')
    const bar = await screen.findByRole('navigation', { name: /sections/i })
    expect(within(bar).getAllByRole('link')).toHaveLength(4)
    await userEvent.click(within(bar).getByRole('button', { name: /more/i }))
    const sheet = await screen.findByRole('dialog', { name: /more sections/i })
    expect(within(sheet).getAllByRole('link')).toHaveLength(9)
  })

  it.each([
    ['/app/analysis/matchups', /\d+ games/i],
    ['/app/constructed', /standard/i],
    ['/app/limited', /^limited$/i],
    ['/app/brawl', /^brawl$/i],
    ['/app/ladders', /ladders/i],
    ['/app/export', /export/i],
    ['/app/overlay', /overlay/i],
    ['/app/settings', /settings/i],
    ['/app/tutorial', /welcome to arena coach/i],
    ['/app/brain', /brain/i],
  ])('%s has its heading', async (path, name) => {
    renderApp(path)
    expect(await screen.findByRole('heading', { level: 1, name })).toBeInTheDocument()
  })

  it.each([
    ['/app/matches/nope', /\d+ games/i],
    ['/app/limited/nope', /^limited$/i],
    ['/app/brawl/nope', /^brawl$/i],
    ['/app/ladders/nope', /ladders/i],
    [`/app/ladders/${FIXTURE_LADDERS[0].id}/players/nope`, new RegExp(FIXTURE_LADDERS[0].name, 'i')],
  ])('unknown %s goes back to its list', async (path, name) => {
    renderApp(path)
    expect(await screen.findByRole('heading', { level: 1, name })).toBeInTheDocument()
  })
})

describe('new version check', async () => {
  const { isStale } = await import('./NewVersion')
  it('offers a reload only when the live build differs', () => {
    expect(isStale('a', { build: 'b' })).toBe(true)
    expect(isStale('a', { build: 'a' })).toBe(false)
    expect(isStale('a', null)).toBe(false)
    expect(isStale('a', { nope: 1 })).toBe(false)
  })
})

describe('mobile detection', async () => {
  const { isMobileDevice } = await import('../../hooks/useIsMobile')
  it('knows phones and tablets, including an iPad that says Macintosh', () => {
    expect(isMobileDevice({ userAgentData: { mobile: true } })).toBe(true)
    expect(isMobileDevice({ userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X)' })).toBe(true)
    expect(isMobileDevice({ userAgent: 'Mozilla/5.0 (Linux; Android 15; Pixel 9)' })).toBe(true)
    expect(isMobileDevice({ userAgent: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)', maxTouchPoints: 5 })).toBe(true)
    expect(isMobileDevice({ userAgent: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)', maxTouchPoints: 0 })).toBe(false)
    expect(isMobileDevice({ userAgent: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64)' })).toBe(false)
  })
})
