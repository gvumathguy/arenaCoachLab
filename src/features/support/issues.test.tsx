import { act, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it } from 'vitest'
import { renderApp } from '../../test/renderApp'
import { createFakeServices } from '../../core/services/appServices'
import { LocalTicketService } from '../../core/services/ticketService'
import { LocalAuthService } from '../../core/services/accountService'

afterEach(() => localStorage.clear())

/** Fake services showing the player's own tickets (an empty store), not the demo's. */
function playerTickets() {
  const services = createFakeServices({ stepMs: 0, delayMs: 0 })
  services.tickets = new LocalTicketService({ auth: services.auth as LocalAuthService })
  return services
}

const fill = async (label: string | RegExp, text: string) => userEvent.type(screen.getByRole('textbox', { name: label }), text)

describe('Settings › Support: where live puts the issue links', () => {
  it('shows Submit an issue and Your issues, with "New reply from support" while support’s reply is unread', async () => {
    renderApp('/app/settings')
    const links = within(document.getElementById('your-issues')!)
    expect(links.getByRole('link', { name: /Submit an issue/ })).toHaveAttribute('href', '/app/settings/issues/new')
    const yours = links.getByRole('link', { name: /Your issues/ })
    expect(yours).toHaveAttribute('href', '/app/settings/issues')
    expect(within(yours).getByText('New reply from support')).toBeInTheDocument()
  })

  it('the help chat offers Submit an issue too', () => {
    renderApp('/app/settings')
    const chat = screen.getByRole('list', { name: 'Help chat' }).closest('.support') as HTMLElement
    expect(within(chat).getByRole('link', { name: /Submit an issue/ })).toHaveAttribute('href', '/app/settings/issues/new')
  })
})

describe('Submit an issue (live issues.dart SubmitIssuePage)', () => {
  it('needs a subject and a description, in live’s words', async () => {
    renderApp('/app/settings/issues/new', playerTickets())
    expect(screen.getByRole('heading', { name: 'Submit an issue' })).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Submit and open chat' }))
    expect(screen.getByText('Add a short subject')).toBeInTheDocument()
    expect(screen.getByText('Tell us what happened')).toBeInTheDocument()
  })

  it('chat in the app: submits and opens the issue’s thread with the description', async () => {
    renderApp('/app/settings/issues/new', playerTickets())
    await userEvent.click(screen.getByRole('radio', { name: 'Feature request' }))
    await fill('Subject', 'Rank graph')
    await fill('What happened?', 'Could the dashboard show my rank over time?')
    expect(screen.getByText(/You’ll see our replies here/)).toBeInTheDocument()
    expect(screen.getByText('We include your app version, device and account ID (not your email).')).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Submit and open chat' }))
    expect(await screen.findByRole('heading', { name: 'Rank graph' })).toBeInTheDocument()
    // (The form may still be leaving: Motion's exit never ends in jsdom.)
    expect(within(screen.getByRole('list', { name: 'Conversation' })).getByText('Could the dashboard show my rank over time?')).toBeInTheDocument()
    expect(screen.getByText(/Feature request · Chat in the app/)).toBeInTheDocument()
    expect(screen.getByText('Open')).toBeInTheDocument()
  })

  it('email me: asks where to reply, then says the issue was sent (the mail app is not in the Lab)', async () => {
    renderApp('/app/settings/issues/new', playerTickets())
    await userEvent.click(screen.getByRole('radio', { name: 'Email me' }))
    await fill('Subject', 'Refund')
    await fill('What happened?', 'Charged twice.')
    await userEvent.click(screen.getByRole('button', { name: 'Submit and open email' }))
    expect(screen.getByText('Enter the address we should reply to')).toBeInTheDocument()
    await fill('Reply to', 'me@example.com')
    await userEvent.click(screen.getByRole('button', { name: 'Submit and open email' }))
    expect(await screen.findByText(/Issue #.+ sent\. We’ll reply by email\./)).toBeInTheDocument()
    expect(screen.getByText(/open your email app with the issue number/)).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'Your issues' })).toBeInTheDocument()
  })

  it('says live’s daily limit after 5 issues', async () => {
    const services = playerTickets()
    for (let i = 0; i < 5; i++) await services.tickets.submit({ category: 'bug', subject: `S${i}`, body: 'b', contactMethod: 'chat' })
    renderApp('/app/settings/issues/new', services)
    await fill('Subject', 'Sixth')
    await fill('What happened?', 'More')
    await userEvent.click(screen.getByRole('button', { name: 'Submit and open chat' }))
    expect(await screen.findByText('You can submit up to 5 issues a day. Please add to an open one instead.')).toBeInTheDocument()
  })

  it('on demo data, says the issue is kept only until a reload', () => {
    renderApp('/app/settings/issues/new')
    expect(screen.getByText('You’re looking at demo data, so this issue is kept only until you reload the page.')).toBeInTheDocument()
  })
})

describe('Your issues and the thread (live MyIssuesPage, IssueThreadPage)', () => {
  it('lists the issues with status and the new-reply mark; opening the list clears the Settings dot', async () => {
    const { services } = renderApp('/app/settings')
    // The nav's Settings link carries the dot while support’s reply is unread.
    const settingsLinks = () => screen.getAllByRole('link', { name: 'Settings' })
    expect(settingsLinks().some((l) => l.querySelector('.nav-dot'))).toBe(true)
    await userEvent.click(screen.getByRole('link', { name: /Your issues/ }))
    expect(await screen.findByRole('heading', { name: 'Your issues' })).toBeInTheDocument()
    const row = screen.getByRole('link', { name: /Last night’s games didn’t sync/ })
    expect(within(row).getByText(/Sync · .* · new reply/)).toBeInTheDocument()
    expect(within(row).getByText('In progress')).toBeInTheDocument()
    expect(within(screen.getByRole('link', { name: /Deck names cut off/ })).getByText('Closed')).toBeInTheDocument()
    await waitFor(() => expect(settingsLinks().some((l) => l.querySelector('.nav-dot'))).toBe(false))
    let unread = true
    services.tickets.watchUnread((v) => { unread = v })()
    expect(unread).toBe(false)
  })

  it('shows 4, then Show more', async () => {
    const services = playerTickets()
    for (let i = 0; i < 5; i++) await services.tickets.submit({ category: 'bug', subject: `Issue ${i}`, body: 'b', contactMethod: 'chat' })
    renderApp('/app/settings/issues', services)
    expect(screen.getAllByRole('link', { name: /^Issue \d/ })).toHaveLength(4)
    await userEvent.click(screen.getByRole('button', { name: 'Show more (1)' }))
    expect(screen.getAllByRole('link', { name: /^Issue \d/ })).toHaveLength(5)
    expect(screen.getByRole('button', { name: 'Show less' })).toBeInTheDocument()
  })

  it('an empty list says so in live’s words', () => {
    renderApp('/app/settings/issues', playerTickets())
    expect(screen.getByText('No issues yet. Submit one and we’ll reply here or by email.')).toBeInTheDocument()
  })

  it('the thread shows support’s reply, marks it seen, and takes a reply', async () => {
    const { services } = renderApp('/app/settings/issues')
    await userEvent.click(screen.getByRole('link', { name: /Last night’s games didn’t sync/ }))
    expect(await screen.findByText(/Player-prev\.log/)).toBeInTheDocument()
    expect(screen.getByText(/^Arena Coach support ·/)).toBeInTheDocument()
    expect(screen.getByText(/^Description ·/)).toBeInTheDocument()
    await fill('Add a message', 'Uploaded it, two games came back.')
    await userEvent.click(screen.getByRole('button', { name: 'Send' }))
    expect(await screen.findByText('Uploaded it, two games came back.')).toBeInTheDocument()
    expect(screen.getByRole('textbox', { name: 'Add a message' })).toHaveValue('')
    let mine: { lastAdminReplyAt?: string; lastSeenAt?: string }[] = []
    services.tickets.watchMine((l) => { mine = l })()
    const t = mine.find((x) => x.lastAdminReplyAt)!
    expect(Date.parse(t.lastSeenAt!)).toBeGreaterThanOrEqual(Date.parse(t.lastAdminReplyAt!))
  })

  it('a closed issue offers Reopen instead of the reply box; reopened, it takes replies again', async () => {
    renderApp('/app/settings/issues')
    await userEvent.click(screen.getByRole('link', { name: /Deck names cut off/ }))
    expect(await screen.findByText('This issue is closed.')).toBeInTheDocument()
    expect(screen.queryByRole('textbox', { name: 'Add a message' })).not.toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Reopen' }))
    expect(await screen.findByText('Issue reopened')).toBeInTheDocument()
    expect(screen.getByRole('textbox', { name: 'Add a message' })).toBeInTheDocument()
  })

  it('a ticket that isn’t there says so', () => {
    renderApp('/app/settings/issues/nope', playerTickets())
    expect(screen.getByText('This issue isn’t available.')).toBeInTheDocument()
  })

  it('a long unbroken subject is cut with … in the title', async () => {
    const services = playerTickets()
    const t = await services.tickets.submit({ category: 'bug', subject: 'x'.repeat(110), body: 'b', contactMethod: 'chat' })
    renderApp(`/app/settings/issues/${t.id}`, services)
    const h = screen.getByRole('heading', { level: 1 })
    expect(h.textContent).toBe(`${'x'.repeat(60)}…`)
  })

  it('announces only support replies that arrive after the thread opened (the list itself isn’t a live region)', async () => {
    const services = playerTickets()
    const auth = services.auth as LocalAuthService
    const t = await services.tickets.submit({ category: 'bug', subject: 'Help', body: 'b', contactMethod: 'chat' })
    renderApp(`/app/settings/issues/${t.id}`, services)
    expect(screen.getByRole('list', { name: 'Conversation' })).not.toHaveAttribute('aria-live')
    const announce = () => screen.getByTestId('issue-announce').textContent
    expect(announce()).toBe('')
    await userEvent.type(screen.getByRole('textbox', { name: 'Add a message' }), 'More info{Enter}')
    expect(announce()).toBe('')
    const me = auth.user()
    ;(auth as unknown as { current: unknown }).current = { uid: 'admin-1', email: 'boss@example.com', anonymous: false, admin: true, createdAt: '' }
    await act(() => services.tickets.adminReply(t, 'Fixed now.'))
    ;(auth as unknown as { current: unknown }).current = me
    await waitFor(() => expect(announce()).toBe('New reply from support: Fixed now.'))
  })
})

describe('Settings › Reset Lab data', () => {
  it('puts the demo tickets back as they were', async () => {
    const { services } = renderApp('/app/settings')
    await services.tickets.submit({ category: 'bug', subject: 'Made on demo', body: 'b', contactMethod: 'chat' })
    await userEvent.click(screen.getByRole('button', { name: 'Reset Lab data' }))
    await userEvent.click(screen.getByRole('button', { name: 'Yes, reset' }))
    let mine: { subject: string }[] = []
    services.tickets.watchMine((l) => { mine = l })()
    expect(mine.map((t) => t.subject)).not.toContain('Made on demo')
    expect(mine.length).toBeGreaterThan(0)
  })
})

describe('Submit an issue: review fixes', () => {
  it('after a failed submit, focus goes to the first field that needs fixing', async () => {
    renderApp('/app/settings/issues/new', playerTickets())
    await userEvent.click(screen.getByRole('button', { name: 'Submit and open chat' }))
    expect(screen.getByRole('textbox', { name: 'Subject' })).toHaveFocus()
    await fill('Subject', 'S')
    await userEvent.click(screen.getByRole('button', { name: 'Submit and open chat' }))
    expect(screen.getByRole('textbox', { name: 'What happened?' })).toHaveFocus()
  })

  it('checks the cleaned reply-to address and refuses one over 254 characters', async () => {
    renderApp('/app/settings/issues/new', playerTickets())
    await userEvent.click(screen.getByRole('radio', { name: 'Email me' }))
    await fill('Subject', 'S')
    await fill('What happened?', 'B')
    const email = screen.getByRole('textbox', { name: 'Reply to' })
    await userEvent.click(email)
    await userEvent.paste(`${'a'.repeat(250)}@example.com`)
    await userEvent.click(screen.getByRole('button', { name: 'Submit and open email' }))
    expect(screen.getByText('Enter the address we should reply to')).toBeInTheDocument()
    expect(email).toHaveFocus()
  })
})
