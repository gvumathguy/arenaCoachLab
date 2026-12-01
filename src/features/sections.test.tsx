import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { createFakeServices } from '../core/services/appServices'
import { FIXTURE_LADDERS, FIXTURE_MATCHES } from '../core/fixtures'
import { renderApp } from '../test/renderApp'

afterEach(() => { vi.restoreAllMocks(); localStorage.clear() })
const L = FIXTURE_LADDERS[0]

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
  it('saves a match note', async () => {
    const services = createFakeServices({ stepMs: 0, delayMs: 0 })
    renderApp(`/app/ladders/${L.id}`, services)
    const box = (await screen.findAllByRole('textbox', { name: /note/i }))[0]
    await userEvent.type(box, 'Mulled to six twice')
    await userEvent.click(screen.getAllByRole('button', { name: /save note/i })[0])
    expect(services.ladders.get(L.id)!.matches.some((m) => m.note === 'Mulled to six twice')).toBe(true)
  })
})

describe('Export', () => {
  it('previews CSV and copies it', async () => {
    const write = vi.fn().mockResolvedValue(undefined)
    Object.defineProperty(navigator, 'clipboard', { value: { writeText: write }, configurable: true })
    renderApp('/app/export')
    const preview = await screen.findByLabelText(/preview/i)
    expect(preview.textContent!.startsWith('date,deck,format')).toBe(true)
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
  it('reset restores Lab data after a note and a Sync', async () => {
    const services = createFakeServices({ stepMs: 0, delayMs: 0 })
    services.ladders.setNote(L.id, L.matches[0].id, 'temp')
    await services.sync.sync()
    expect(services.decks.allMatches().length).toBe(FIXTURE_MATCHES.length + 6)
    renderApp('/app/settings', services)
    await userEvent.click(await screen.findByRole('button', { name: /reset lab data/i }))
    await userEvent.click(screen.getByRole('button', { name: /yes, reset/i }))
    await waitFor(() => expect(services.decks.allMatches().length).toBe(FIXTURE_MATCHES.length))
    expect(services.ladders.get(L.id)!.matches[0].note).toBeUndefined()
    expect(services.sync.phase).toBe('idle')
  })
  it('outward actions say they are not in the Lab', async () => {
    renderApp('/app/settings')
    await userEvent.click(await screen.findByRole('button', { name: /join the discord/i }))
    expect(screen.getByText(/not in the lab/i)).toBeInTheDocument()
  })
})

describe('Tutorial, Overlay, Coach', () => {
  it('tutorial has three steps and starts a Sync from the dashboard', async () => {
    renderApp('/app/tutorial')
    expect(await screen.findAllByRole('listitem', { name: /step/i })).toHaveLength(3)
    await userEvent.click(screen.getByRole('link', { name: /go to sync/i }))
    expect(await screen.findByRole('heading', { level: 1, name: /dashboard/i })).toBeInTheDocument()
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
