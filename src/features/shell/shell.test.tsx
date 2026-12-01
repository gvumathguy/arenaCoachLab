import { screen, within } from '@testing-library/react'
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
  })
})

describe('navigation', () => {
  it('lists all 13 sections and marks the current one', async () => {
    renderApp('/app/analysis')
    const nav = await screen.findByRole('navigation', { name: /sections/i })
    expect(within(nav).getAllByRole('link')).toHaveLength(13)
    expect(within(nav).getByRole('link', { name: /analysis/i })).toHaveAttribute('aria-current', 'page')
    expect(NAV.map((n) => n.label)).toEqual(['Dashboard', 'Decks', 'Analysis', 'Coach', 'Constructed', 'Limited', 'Brawl', 'Ladders', 'Export', 'Overlay', 'Settings', 'Tutorial', 'Brain'])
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
    ['/app/limited', /\d+ runs/i],
    ['/app/brawl', /commanders/i],
    ['/app/ladders', /ladders/i],
    ['/app/export', /export/i],
    ['/app/overlay', /overlay/i],
    ['/app/settings', /settings/i],
    ['/app/tutorial', /set up|tutorial/i],
    ['/app/brain', /brain/i],
  ])('%s has its heading', async (path, name) => {
    renderApp(path)
    expect(await screen.findByRole('heading', { level: 1, name })).toBeInTheDocument()
  })

  it.each([
    ['/app/matches/nope', /\d+ games/i],
    ['/app/limited/nope', /\d+ runs/i],
    ['/app/brawl/nope', /commanders/i],
    ['/app/ladders/nope', /ladders/i],
    [`/app/ladders/${FIXTURE_LADDERS[0].id}/players/nope`, new RegExp(FIXTURE_LADDERS[0].name, 'i')],
  ])('unknown %s goes back to its list', async (path, name) => {
    renderApp(path)
    expect(await screen.findByRole('heading', { level: 1, name })).toBeInTheDocument()
  })
})
