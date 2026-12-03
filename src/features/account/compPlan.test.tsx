import { act, screen, within } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { renderApp } from '../../test/renderApp'
import { createFakeServices } from '../../core/services/appServices'
import { LocalSubscriptionService } from '../../core/services/accountService'
import { PLAN_NAMES } from '../../core/billing/products'

describe('Plans page with a complimentary plan', () => {
  it('says "Complimentary Pro (granted by an admin)" and offers no purchase for that plan', async () => {
    const services = createFakeServices({ stepMs: 0, delayMs: 0 })
    services.billing = new LocalSubscriptionService(services.auth, { comp: { get: () => 'pro', subscribe: () => () => {} } })
    renderApp('/app/plans', services)
    await act(async () => { await services.auth.createAccount('p@example.com', 'longpassword') })
    expect((await screen.findAllByText('Complimentary Pro (granted by an admin)')).length).toBeGreaterThan(0)
    const pro = screen.getByRole('heading', { level: 2, name: PLAN_NAMES.pro }).closest('li') as HTMLElement
    expect(within(pro).queryByRole('button', { name: /Subscribe/ })).toBeNull()
    const coach = screen.getByRole('heading', { level: 2, name: PLAN_NAMES.pro_coach }).closest('li') as HTMLElement
    expect(within(coach).getByRole('button', { name: /Subscribe/ })).toBeInTheDocument()
  })
})
