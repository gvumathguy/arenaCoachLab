import { act, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'
import { renderApp } from '../../test/renderApp'
import { FakeAdminService, isTroubleMaker } from '../../core/services/adminService'

describe('Admin', () => {
  it('sends non-admins back to the dashboard', async () => {
    renderApp('/app/admin')
    expect(await screen.findByRole('heading', { level: 1, name: /dashboard/i })).toBeInTheDocument()
  })

  it('an admin blocks a player, works a ticket and messages everyone', async () => {
    const { services } = renderApp('/app/settings')
    await act(async () => { await services.auth.createAccount('admin@arenacoach.lab', 'longpassword') })
    await userEvent.click(await screen.findByRole('link', { name: 'Admin' }))
    expect(await screen.findByRole('heading', { level: 1, name: 'Admin' })).toBeInTheDocument()
    const users = screen.getByRole('table', { name: 'Users' })
    await userEvent.click(within(users).getAllByRole('button', { name: 'Block' })[0])
    expect(within(users).getAllByRole('button', { name: 'Unblock' })).toHaveLength(1)
    await userEvent.click(screen.getAllByRole('button', { name: 'Mark answered' })[0])
    await userEvent.type(screen.getByLabelText('Message'), 'Maintenance at 18:00 UTC')
    await userEvent.click(screen.getByRole('button', { name: 'Send to everyone' }))
    expect(screen.getAllByText(/Maintenance at 18:00 UTC/).length).toBeGreaterThan(1)
    await userEvent.click(screen.getByRole('button', { name: 'Close message' }))
  })

  it('flags trouble makers and expires the broadcast after a day', () => {
    let now = 0
    const a = new FakeAdminService(() => now)
    expect(a.accounts().filter(isTroubleMaker).length).toBeGreaterThan(0)
    a.sendBroadcast('hi')
    expect(a.broadcast()?.text).toBe('hi')
    now = 86_400_001
    expect(a.broadcast()).toBeNull()
  })
})
