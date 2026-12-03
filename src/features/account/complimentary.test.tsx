import { act, screen } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'
import { renderApp } from '../../test/renderApp'
import { createFakeServices } from '../../core/services/appServices'
import { withComplimentary, type ComplimentarySource } from '../../core/services/complimentary'
import { Listeners } from '../../core/services/listeners'

afterEach(() => localStorage.clear())

class Switch implements ComplimentarySource {
  on = false
  private l = new Listeners()
  complimentary = () => this.on
  subscribe = (fn: () => void) => this.l.subscribe(fn)
  set(v: boolean) {
    this.on = v
    this.l.notify()
  }
}

async function freeUser(path: string) {
  const fake = createFakeServices({ stepMs: 0, delayMs: 0 })
  await fake.auth.createAccount('friend@example.com', 'longpassword')
  const list = new Switch()
  list.set(true)
  const r = renderApp(path, { ...fake, billing: withComplimentary(fake.billing, list) })
  return { ...r, list }
}

describe('complimentary access (Free Users) in the app', () => {
  it('Plans says Complimentary, with no prices, trial, Remove ads or checkout', async () => {
    const { list } = await freeUser('/app/plans')
    expect(await screen.findByText('Everything is unlocked on your account, with nothing to pay.')).toBeInTheDocument()
    expect(screen.getAllByText('Complimentary').length).toBeGreaterThan(0)
    expect(screen.queryByText(/\$\d/)).toBeNull()
    expect(screen.queryByRole('button', { name: /Subscribe|Start free trial|Remove ads|Buy for|Restore purchases/ })).toBeNull()
    expect(screen.queryByText(/RevenueCat checkout/)).toBeNull()
    // Taken off the list: the plans come back.
    act(() => list.set(false))
    expect(await screen.findByRole('button', { name: 'Start free trial' })).toBeInTheDocument()
  })

  it('shows no ad slot', async () => {
    await freeUser('/app')
    expect(await screen.findByRole('heading', { level: 1 })).toBeInTheDocument()
    expect(screen.queryByRole('complementary', { name: 'Advertisement' })).toBeNull()
  })

  it('Settings shows the plan as Complimentary and no Ad-free invite reward', async () => {
    await freeUser('/app/settings')
    expect((await screen.findAllByText('Complimentary')).length).toBeGreaterThan(0)
    expect(screen.queryByText(/earns you a week of Ad-free/)).toBeNull()
  })
})
