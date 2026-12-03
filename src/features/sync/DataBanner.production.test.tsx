import { describe, expect, it, vi } from 'vitest'
import { render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router'

vi.mock('../../core/build', () => ({ PRODUCTION: true, BACKEND_ON: false }))

describe('DataBanner in the production build', () => {
  it('has no "Show demo games" switch on the dashboard', async () => {
    const { DataBanner } = await import('./DataBanner')
    const { ServicesProvider, createFakeServices } = await import('../../core/services/appServices')
    const services = createFakeServices()
    services.decks.setSource?.('player')
    render(<MemoryRouter><ServicesProvider services={services}><DataBanner /></ServicesProvider></MemoryRouter>)
    expect(screen.queryByRole('button', { name: /show demo games/i })).toBeNull()
  })
})
