import { act, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it } from 'vitest'
import { renderApp } from '../../test/renderApp'
import type { FakeAdminService } from '../../core/services/adminService'

async function asAdmin(path = '/app/settings') {
  const r = renderApp(path)
  await act(async () => { await r.services.auth.createAccount('admin@arenacoach.lab', 'longpassword') })
  return r
}
async function openAdmin() {
  const r = await asAdmin()
  await userEvent.click(await screen.findByRole('link', { name: /^Admin/ }))
  await screen.findByRole('heading', { level: 2, name: 'Users' })
  return r
}
const card = (name: string) => screen.getByRole('heading', { level: 2, name }).closest('section') as HTMLElement

beforeEach(() => localStorage.clear())

describe('Admin', () => {
  it('non-admins have no Admin item, and a deep link shows nothing', async () => {
    renderApp('/app/admin')
    await waitFor(() => expect(screen.getByRole('region', { name: 'Admin' })).toBeInTheDocument())
    expect(screen.queryByRole('heading', { level: 1, name: 'Admin' })).toBeNull()
    expect(screen.queryByRole('link', { name: /^Admin/ })).toBeNull()
  })

  it('shows the open-ticket badge on the Admin item, two tabs, the period and every card', async () => {
    await openAdmin()
    const link = screen.getAllByRole('link', { name: /^Admin/ })[0]
    expect(within(link).getByLabelText(/open tickets/)).toHaveTextContent(/^\d+$/)
    expect(screen.getByRole('tab', { name: 'Operations' })).toHaveAttribute('aria-selected', 'true')
    for (const h of ['Message everyone', 'Users', 'Games', 'Overlay usage', 'Health and crashes', 'Error monitoring', 'Ladders on Discord', 'Technical support', 'Trouble makers', 'Subscriptions and engagement', 'Website']) {
      expect(screen.getByRole('heading', { level: 2, name: h })).toBeInTheDocument()
    }
    expect(screen.getByText(/Loaded just now/)).toBeInTheDocument()
    await userEvent.click(within(screen.getByRole('group', { name: 'Period' })).getByRole('button', { name: 'All time' }))
    expect(within(card('Website')).getByText('Usage and traffic: all time')).toBeInTheDocument()
  })

  it('broadcast: confirm, send, the banner (closed per message, remembered), take it down', async () => {
    await openAdmin()
    const b = card('Message everyone')
    await userEvent.type(within(b).getByLabelText('Message'), 'Maintenance at 18:00 UTC')
    await userEvent.click(within(b).getByRole('button', { name: 'Send to everyone' }))
    const dialog = await screen.findByRole('dialog', { name: 'Message everyone signed in?' })
    await userEvent.click(within(dialog).getByRole('button', { name: 'Send' }))
    expect(await within(b).findByText('Showing now')).toBeInTheDocument()
    const banner = screen.getByText('Message from Arena Coach').closest('.broadcast') as HTMLElement
    expect(within(banner).getByText('Maintenance at 18:00 UTC')).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Close message' }))
    expect(screen.queryByText('Message from Arena Coach')).toBeNull()
    expect(Object.keys(localStorage).some((k) => k.startsWith('acl-broadcast-closed-'))).toBe(true)
    await userEvent.click(within(b).getByRole('button', { name: 'Take it down' }))
    expect(await within(b).findByText('Nothing showing')).toBeInTheDocument()
  })

  it('Online now: search, sign out on all devices (confirmed), message a player', async () => {
    const { services } = await openAdmin()
    await userEvent.click(screen.getByTestId('kpi-online'))
    const panel = await screen.findByRole('dialog', { name: /^Online now · \d+/ })
    const rows = within(panel).getByRole('list', { name: 'Online now' })
    const first = within(rows).getAllByRole('listitem')[0]
    await userEvent.click(within(first).getByRole('button', { name: 'Sign out on all devices' }))
    await userEvent.click(within(first).getByRole('button', { name: 'Sign out' }))
    expect((services.admin as FakeAdminService).signedOut).toHaveLength(1)
    await userEvent.type(within(panel).getByRole('searchbox'), 'zzz-nobody')
    expect(within(panel).getByText(/Nobody online matches/)).toBeInTheDocument()
    await userEvent.clear(within(panel).getByRole('searchbox'))
    await userEvent.click(within(within(panel).getByRole('list', { name: 'Online now' })).getAllByRole('button', { name: /^Message / })[0])
    const thread = await screen.findByRole('dialog', { name: /^Message / })
    expect(within(thread).getByText(/Start a conversation/)).toBeInTheDocument()
    await userEvent.type(within(thread).getByPlaceholderText('Message the user'), 'Hi from support')
    await userEvent.click(within(thread).getByRole('button', { name: 'Send' }))
    expect(await screen.findByText('Hi from support')).toBeInTheDocument()
  })

  it('Registered: every account a page at a time, search, sort, and a block with a reason', async () => {
    await openAdmin()
    await userEvent.click(screen.getByTestId('kpi-registered'))
    const panel = await screen.findByRole('dialog', { name: /^Registered · / })
    const list = () => within(panel).getByRole('list', { name: 'Registered accounts' })
    await waitFor(() => expect(within(list()).getAllByRole('listitem')).toHaveLength(100))
    await userEvent.click(within(panel).getByRole('button', { name: /Load more/ }))
    await waitFor(() => expect(within(list()).getAllByRole('listitem')).toHaveLength(140))
    await userEvent.type(within(panel).getByRole('searchbox'), 'ash0@')
    const row = within(list()).getAllByRole('listitem')[0]
    await userEvent.click(within(row).getByRole('button', { name: /^Not blocked/ }))
    await userEvent.type(within(row).getByLabelText('Reason (optional, shown to them)'), 'Spam')
    await userEvent.click(within(row).getByRole('button', { name: 'Block' }))
    expect(await within(row).findByRole('button', { name: /^Blocked/ })).toBeInTheDocument()
    expect(within(row).getByRole('link', { name: 'Email them about the block' })).toHaveAttribute('href', expect.stringMatching(/^mailto:ash0%40example\.com/))
    expect(await screen.findByText(/Blocked Ash\d+: signed out, sign-in disabled/)).toBeInTheDocument()
  })

  it('Plan: an admin grants a complimentary plan (confirmed), sees who granted it, and takes it back', async () => {
    await openAdmin()
    await userEvent.click(screen.getByTestId('kpi-registered'))
    const panel = await screen.findByRole('dialog', { name: /^Registered · / })
    await userEvent.type(within(panel).getByRole('searchbox'), 'ash0@')
    const row = await waitFor(() => within(within(panel).getByRole('list', { name: 'Registered accounts' })).getAllByRole('listitem')[0])
    const select = await within(row).findByRole('combobox', { name: /^Plan for / })
    await waitFor(() => expect(select).toBeEnabled())
    await userEvent.selectOptions(select, 'pro_coach')
    await userEvent.click(within(row).getByRole('button', { name: 'Confirm' }))
    expect(await within(row).findByText(/Pro \+ Coach granted by you/)).toBeInTheDocument()
    await userEvent.selectOptions(select, '')
    expect(within(row).getByText(/back to Free\?/)).toBeInTheDocument()
    await userEvent.click(within(row).getByRole('button', { name: 'Confirm' }))
    await waitFor(() => expect(within(row).queryByText(/granted by/)).toBeNull())
  })

  it('All players: the Complimentary filter lists the accounts with a complimentary plan', async () => {
    await openAdmin()
    await userEvent.click(screen.getByRole('tab', { name: 'All players' }))
    await screen.findByRole('heading', { level: 2, name: 'All players' })
    await userEvent.click(screen.getByRole('button', { name: 'Complimentary' }))
    const list = await screen.findByRole('list', { name: 'Complimentary accounts' })
    expect(within(list).getAllByRole('listitem').length).toBe(2)
  })

  it('Technical support: thread as admin, reply, status, notes; delete asks first', async () => {
    await openAdmin()
    const s = card('Technical support')
    await waitFor(() => expect(within(s).getAllByRole('listitem').length).toBeGreaterThan(0))
    const first = within(within(s).getByRole('list', { name: 'Tickets' })).getAllByRole('listitem')[0]
    await userEvent.click(within(first).getAllByRole('button')[0])
    const thread = await screen.findByRole('dialog')
    expect(await within(thread).findByText('Admin notes')).toBeInTheDocument()
    await userEvent.type(within(thread).getByPlaceholderText('Reply'), 'Looking into it')
    await userEvent.click(within(thread).getByRole('button', { name: 'Send' }))
    expect(await within(thread).findByText('Looking into it')).toBeInTheDocument()
    await userEvent.type(within(thread).getByPlaceholderText('Add a note for admins'), 'Asked for Player-prev.log')
    await userEvent.click(within(thread).getByRole('button', { name: 'Add note' }))
    expect(await within(thread).findByText('Asked for Player-prev.log')).toBeInTheDocument()
    await userEvent.selectOptions(within(thread).getByLabelText('Change status'), 'closed')
    expect(await screen.findByText('Status: Closed')).toBeInTheDocument()
    await userEvent.click(within(thread).getByRole('button', { name: 'Close' }))
    await userEvent.click(within(within(s).getByRole('list', { name: 'Tickets' })).getAllByRole('button', { name: 'Delete permanently' })[0])
    expect(await screen.findByRole('dialog', { name: /Delete 1 ticket permanently\?/ })).toBeInTheDocument()
  })

  it('Trouble makers: a row shows that account’s tickets; Find a player', async () => {
    await openAdmin()
    const t = card('Trouble makers')
    await userEvent.click(within(t).getByRole('button', { name: 'All time' }))
    await waitFor(() => expect(within(t).getByRole('list', { name: 'Trouble makers' }).children.length).toBeGreaterThan(0))
    await userEvent.click(within(within(t).getByRole('list', { name: 'Trouble makers' })).getAllByRole('button')[0])
    expect(await within(card('Technical support')).findByText(/^Tickets from /)).toBeInTheDocument()
    await userEvent.type(within(t).getByLabelText('Find a player'), 'bryn1@example.com')
    await userEvent.click(within(t).getByRole('button', { name: 'Find' }))
    expect(await within(t).findByText('bryn1@example.com')).toBeInTheDocument()
  })

  it('Health: crash issues grouped with states (a regression shows), a state change, the Export dialog', async () => {
    await openAdmin()
    const h = card('Health and crashes')
    await userEvent.click(within(within(h).getByRole('group', { name: 'Health range' })).getByRole('button', { name: 'All time' }))
    const list = await within(h).findByRole('list', { name: 'Crash issues' })
    expect(within(list).getByText(/^Regressed/)).toBeInTheDocument()
    await userEvent.selectOptions(within(list).getAllByRole('combobox')[0], 'in_works')
    expect(await screen.findByText('Issue set to In works')).toBeInTheDocument()
    await userEvent.click(within(h).getByRole('button', { name: 'Export' }))
    expect(await screen.findByRole('dialog', { name: 'Export crash reports and logs' })).toBeInTheDocument()
  })

  it('a new crash while the page is open says so and marks it New', async () => {
    const { services } = await openAdmin()
    act(() => (services.admin as FakeAdminService).pushIssue({ kind: 'ticket', id: 'x1', label: 'New ticket: Sync stopped' }))
    expect(await screen.findByText('New ticket: Sync stopped')).toBeInTheDocument()
  })

  it('error monitoring and ladder webhooks save; a ladder previews its Discord post', async () => {
    await openAdmin()
    const e = card('Error monitoring')
    await userEvent.click(await within(e).findByRole('button', { name: '25%' }))
    await userEvent.click(within(e).getByRole('checkbox', { name: 'Post to Discord' }))
    await userEvent.type(within(e).getByLabelText('Discord webhook URL'), 'https://example.com/x')
    expect(within(e).getByRole('button', { name: 'Save' })).toBeDisabled()
    await userEvent.clear(within(e).getByLabelText('Discord webhook URL'))
    await userEvent.type(within(e).getByLabelText('Discord webhook URL'), 'https://discord.com/api/webhooks/1/abc')
    await userEvent.click(within(e).getByRole('button', { name: 'Save' }))
    expect(await screen.findByText('Error monitoring saved')).toBeInTheDocument()
    const l = card('Ladders on Discord')
    const preview = (await within(l).findAllByRole('button', { name: /^Preview/ })).find((b) => !(b as HTMLButtonElement).disabled)!
    await userEvent.click(preview)
    expect(within(l).getByLabelText('Discord post preview')).toBeInTheDocument()
  })

  it('All players: every player’s summaries added up, remembered tab', async () => {
    await openAdmin()
    await userEvent.click(screen.getByRole('tab', { name: 'All players' }))
    expect(await screen.findByRole('heading', { level: 2, name: 'All players' })).toBeInTheDocument()
    expect(screen.getByRole('table', { name: 'By format' })).toBeInTheDocument()
    expect(localStorage.getItem('acl-admin-tab')).toBe('allPlayers')
    await userEvent.click(within(screen.getByRole('group', { name: 'Bo1/Bo3' })).getByRole('button', { name: 'Bo3' }))
    expect(screen.getByRole('heading', { level: 2, name: 'Matchups' })).toBeInTheDocument()
  })
})
