import { act, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'
import { renderApp } from '../../test/renderApp'
import { createFakeServices } from '../../core/services/appServices'
import { DraftWatch } from '../../core/services/draftWatch'
import { InMemoryLogSource } from '../../core/services/logSource'

const draftLog = `[UnityCrossThreadLogger]==> Event ${JSON.stringify({ EventName: 'PremierDraft_DSK_20240924', DraftPack: [1, 2], PackNumber: 0, PickNumber: 0 })}\n`

function services() {
  const logs = new InMemoryLogSource([{ name: 'Player.log', text: draftLog }])
  return { ...createFakeServices(), logs, draftWatch: new DraftWatch(logs, 60_000) }
}

describe('draft-start prompt', () => {
  it('offers the free overlay (first picks) and Pro to someone without the plan', async () => {
    renderApp('/app', services())
    const region = await screen.findByRole('region', { name: 'Draft started' })
    expect(region).toHaveTextContent(/Premier Draft.*draft started/)
    expect(region).toHaveTextContent(/first pick of each pack for free/)
    expect(screen.getByRole('button', { name: 'Open overlay' })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'See Pro' })).toHaveAttribute('href', '/app/plans')
  })

  it('offers to open the overlay to a subscriber, and clears once it is open', async () => {
    const svc = services()
    svc.auth.continueAsGuest()
    await svc.billing.purchase('mtgac_limited_overlay_monthly')
    renderApp('/app', svc)
    await userEvent.click(await screen.findByRole('button', { name: 'Open overlay' }))
    expect(await screen.findByRole('heading', { level: 1, name: 'Limited overlay' })).toBeInTheDocument()
    expect(screen.queryByRole('region', { name: 'Draft started' })).toBeNull()
    expect(svc.draftWatch.started).toBeNull()
  })

  it('Not now hides it; Don’t show again turns it off in Settings', async () => {
    const svc = services()
    renderApp('/app', svc)
    await userEvent.click(await screen.findByRole('button', { name: 'Not now' }))
    expect(screen.queryByRole('region', { name: 'Draft started' })).toBeNull()
    await act(async () => { svc.draftWatch.check({ sealed: false, event: 'QuickDraft_Y_1', pack: [1], packNumber: 1, pickNumber: 1, picked: [], complete: false }) })
    await userEvent.click(await screen.findByRole('button', { name: 'Don’t show again' }))
    expect(svc.settings.get().draftPrompt).toBe(false)
    await act(async () => { svc.draftWatch.check({ sealed: false, event: 'QuickDraft_Y_2', pack: [1], packNumber: 1, pickNumber: 1, picked: [], complete: false }) })
    await waitFor(() => expect(screen.queryByRole('region', { name: 'Draft started' })).toBeNull())
  })
})
