import { act, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { createFakeServices } from '../core/services/appServices'
import { FIXTURE_LADDERS, FIXTURE_MATCHES } from '../core/fixtures'
import { renderApp } from '../test/renderApp'

afterEach(() => { vi.restoreAllMocks(); localStorage.clear() })
const L = createFakeServices().ladders.get(FIXTURE_LADDERS[0].id)!

describe('Ladders', () => {
  it('lists ladders and shows standings sorted by rating', async () => {
    renderApp(`/app/ladders/${L.id}`)
    const table = await screen.findByRole('table', { name: /standings/i })
    const ratings = within(table).getAllByRole('row').slice(1).map((r) => Number(r.querySelector('[data-rating]')!.textContent))
    expect(ratings).toEqual([...ratings].sort((a, b) => b - a))
  })
  it('player profile shows record and match log', async () => {
    const p = L.players.find((x) => x.you)!
    renderApp(`/app/ladders/${L.id}/players/${p.id}`)
    expect(await screen.findByRole('heading', { level: 1, name: p.name })).toBeInTheDocument()
    expect(screen.getByText(`${p.wins}–${p.losses}`)).toBeInTheDocument()
    expect(screen.getByRole('list', { name: /match log/i })).toBeInTheDocument()
  })
  it('only the organizer and mods manage a ladder; players record results', async () => {
    const first = renderApp(`/app/ladders/${L.id}`)
    expect(await screen.findByRole('button', { name: 'Add a match result' })).toBeInTheDocument()
    expect(screen.queryByLabelText('Add a player')).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'End season' })).not.toBeInTheDocument()
    first.unmount()
    renderApp('/app/ladders/office')
    expect(await screen.findByLabelText('Add a player')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'End season' })).toBeInTheDocument()
  })
  it('the ladder list shows the ended Wager ladder and points as points', async () => {
    renderApp('/app/ladders')
    const list = await screen.findByRole('list', { name: 'Ladders' })
    expect(within(list).getByText('Summer · ended')).toBeInTheDocument()
    expect(within(list).getAllByText(/ pts$/).length).toBeGreaterThanOrEqual(2)
  })
  it('a ladder deleted while open shows "Ladder not found" with a way back (page and player page)', async () => {
    const page = renderApp('/app/ladders/office')
    await screen.findByRole('heading', { level: 1, name: 'Office Ladder' })
    await act(() => page.services.ladders.deleteLadder('office'))
    expect(screen.getByRole('heading', { level: 1, name: 'Ladder not found' })).toBeInTheDocument()
    expect(screen.getByRole('heading', { level: 1, name: 'Ladder not found' }).closest('section')!.querySelector('a.matchp__back')).toHaveAttribute('href', '/app/ladders')
    page.unmount()
    const player = renderApp('/app/ladders/office/players/you')
    await screen.findByRole('heading', { level: 1, name: 'LabPlayer#20481' })
    await act(() => player.services.ladders.deleteLadder('office'))
    expect(screen.getByRole('heading', { level: 1, name: 'Ladder not found' })).toBeInTheDocument()
  })
  it('lists the ladder\'s matches with why each counts, and no typed notes (dropped)', async () => {
    renderApp(`/app/ladders/${L.id}`)
    expect(await screen.findByRole('heading', { name: 'Matches' })).toBeInTheDocument()
    // Results that don't count yet say so.
    expect(screen.getByText(/^Waiting for LabPlayer#20481: not counted yet · /)).toBeInTheDocument()
    expect(screen.getByText(/^Disputed: not counted · /)).toBeInTheDocument()
    expect(screen.queryByRole('textbox', { name: /note/i })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /save note/i })).not.toBeInTheDocument()
  })
})

describe('Export', () => {
  it('previews CSV and copies it', async () => {
    const write = vi.fn().mockResolvedValue(undefined)
    Object.defineProperty(navigator, 'clipboard', { value: { writeText: write }, configurable: true })
    renderApp('/app/export')
    // The CSV preview is a table of the first rows, with the result as a word.
    const preview = await screen.findByRole('table', { name: 'Preview' })
    expect(within(preview).getAllByRole('columnheader').map((h) => h.textContent)).toEqual(['date', 'deck', 'format', 'result', 'play', 'opponent', 'turns'])
    expect(within(preview).getAllByRole('row')).toHaveLength(7)
    for (const cell of preview.querySelectorAll('td.is-win, td.is-loss')) expect(cell.textContent).toMatch(/^(win|loss)$/)
    expect(screen.getByText(/first 6 of \d+ games/)).toBeInTheDocument()
    expect(screen.getByRole('list', { name: 'Columns in the file' })).toHaveTextContent(/\+6 more/)
    // The manifest says the days the export covers; Download says the file's size.
    expect(screen.getByRole('list', { name: 'What an export holds' })).toHaveTextContent(/[A-Z][a-z]{2} \d+ – [A-Z][a-z]{2} \d+/)
    expect(screen.getByRole('button', { name: /^Download CSV \(\d+(\.\d)? (KB|MB)\)$/ })).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: /copy/i }))
    expect(write).toHaveBeenCalledWith(expect.stringContaining('date,deck,format'))
    await userEvent.click(screen.getByRole('button', { name: 'JSON' }))
    expect((await screen.findByLabelText(/preview/i)).textContent!.trim().startsWith('[')).toBe(true)
  })
})

describe('Settings', () => {
  it('switches theme', async () => {
    renderApp('/app/settings')
    const before = document.documentElement.dataset.theme ?? 'dark'
    await userEvent.click(await screen.findByRole('radio', { name: before === 'dark' ? /light/i : /dark/i }))
    expect(document.documentElement.dataset.theme).not.toBe(before)
  })
  it('reset restores Lab data after a Sync', async () => {
    const services = createFakeServices({ stepMs: 0, delayMs: 0 })
    await services.sync.sync()
    expect(services.decks.allMatches().length).toBe(FIXTURE_MATCHES.length + 6)
    renderApp('/app/settings', services)
    await userEvent.click(await screen.findByRole('button', { name: /reset lab data/i }))
    await userEvent.click(screen.getByRole('button', { name: /yes, reset/i }))
    await waitFor(() => expect(services.decks.allMatches().length).toBe(FIXTURE_MATCHES.length))
    expect(services.sync.phase).toBe('idle')
  })
  it('outward actions say they are not in the Lab', async () => {
    renderApp('/app/settings')
    await userEvent.click(await screen.findByRole('button', { name: /join the discord/i }))
    expect(screen.getByText(/not in the lab/i)).toBeInTheDocument()
  })
})

describe('Tutorial, Overlay, Coach', () => {
  it('tutorial has six steps, a dot each, and says the log never leaves the browser (the steps: sync/firstRun.test.tsx)', async () => {
    renderApp('/app/tutorial')
    expect(await screen.findAllByRole('button', { name: /^Step \d of 6$/ })).toHaveLength(6)
    await userEvent.click(screen.getByRole('button', { name: 'Step 3 of 6' }))
    expect(screen.getByText('Your log is read in this browser and never uploaded.')).toBeInTheDocument()
  })
  it('overlay page opens', async () => {
    renderApp('/app/overlay')
    expect(await screen.findByRole('heading', { level: 1, name: 'Limited overlay' })).toBeInTheDocument()
  })
  it('coach shows the Lab plan line', async () => {
    renderApp('/app/coach?deck=ember-rush')
    expect(await screen.findByText(/questions a week/i)).toBeInTheDocument()
  })
})

describe('ranks on the Constructed and Limited pages', () => {
  it('Constructed shows this season and last season on the one Constructed ladder, and the history', async () => {
    renderApp('/app/constructed/Historic')
    const strip = await screen.findByRole('region', { name: 'Constructed rank' })
    expect(strip).toHaveTextContent(/This season · season 112/)
    expect(strip).toHaveTextContent(/Last season · season 111/)
    expect(screen.getByRole('img', { name: 'Constructed rank by season' })).toBeInTheDocument()
  })
  it('Limited shows the Limited ladder', async () => {
    renderApp('/app/limited')
    expect(await screen.findByRole('region', { name: 'Limited rank' })).toHaveTextContent(/Platinum/)
  })
})
