import { act, screen } from '@testing-library/react'
import { expect, it } from 'vitest'
import { renderApp } from '../../test/renderApp'

it('the overlay needs the Limited Overlay plan, then asks for the log', async () => {
  const { services } = renderApp('/app/overlay')
  expect(await screen.findByRole('link', { name: 'See plans' })).toBeInTheDocument()
  await act(async () => {
    services.auth.continueAsGuest()
    await services.billing.purchase('mtgac_limited_overlay_monthly')
  })
  expect(await screen.findByText(/Connect the MTGA folder so the overlay can follow the log/)).toBeInTheDocument()
})
