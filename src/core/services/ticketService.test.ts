import { describe, expect, it } from 'vitest'
import { LocalAuthService } from './accountService'
import { Listeners } from './listeners'
import { LocalTicketService, DEMO_TICKET_UID, SwitchableTicketService, TICKETS_KEY, deferredTickets, type TicketService } from './ticketService'
import { ISSUE_LIMITS, IssueFailure, LIMIT_MESSAGE, checkDraft, cleanIssueText, isUnread, issueFields, sortTickets, ticketCounts, type IssueDraft, type IssueTicket } from '../tickets'

const draft = (over: Partial<IssueDraft> = {}): IssueDraft => ({ category: 'sync', subject: 'Games missing', body: 'Two games never showed up.', contactMethod: 'chat', ...over })

function memStore() {
  const m = new Map<string, string>()
  return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v), removeItem: (k: string) => void m.delete(k), m }
}

function service(opts: { demo?: boolean; admin?: boolean; now?: number; store?: ReturnType<typeof memStore> } = {}) {
  const auth = new LocalAuthService()
  let demo = opts.demo ?? false
  const store = opts.store ?? memStore()
  const now = () => opts.now ?? Date.parse('2026-12-03T10:00:00Z')
  const source = new Listeners()
  const s = new SwitchableTicketService({
    isDemo: () => demo,
    demo: new LocalTicketService({ auth, demo: true, now }),
    player: new LocalTicketService({ auth, store, now }),
    subscribeSource: (fn) => source.subscribe(fn),
  })
  if (opts.admin) (auth as unknown as { current: unknown }).current = { uid: 'admin-1', email: 'boss@example.com', anonymous: false, admin: true, createdAt: '' }
  else (auth as unknown as { current: unknown }).current = { uid: 'me', email: 'me@example.com', anonymous: false, admin: false, createdAt: '' }
  return { s, auth, store, source, setDemo: (v: boolean) => { demo = v; source.notify() } }
}

const first = <T,>(watch: (on: (v: T) => void) => () => void): T => {
  let got: T | undefined
  const off = watch((v) => { got = v })
  off()
  return got as T
}

describe('tickets: the pure parts (live support_tickets.dart)', () => {
  it('cleans free text: unsafe characters out, trimmed, capped', () => {
    expect(cleanIssueText('  hi​ there\u0007  ', 120)).toBe('hi there')
    expect(cleanIssueText('x'.repeat(200), 120)).toHaveLength(120)
  })

  it('cleans as live’s sanitize.dart: line endings, markup and stray brackets out, capped by code points', () => {
    expect(cleanIssueText('<b>x</b>', 120)).toBe('x')
    expect(cleanIssueText('a<b', 120)).toBe('ab')
    expect(cleanIssueText('one\r\ntwo\rthree', 120)).toBe('one\ntwo\nthree')
    expect(cleanIssueText('ab😀c', 3)).toBe('ab😀')
    expect(cleanIssueText('a 😀', 2)).toBe('a')
  })

  it('checks the cleaned reply-to address, and refuses one over 254 characters instead of cutting it', () => {
    expect(() => checkDraft(draft({ contactMethod: 'email', email: 'me\u200B@example.com' }))).not.toThrow()
    expect(issueFields('u', draft({ contactMethod: 'email', email: 'me\u200B@example.com' }), 'd', 1).email).toBe('me@example.com')
    expect(() => checkDraft(draft({ contactMethod: 'email', email: `${'a'.repeat(250)}@example.com` }))).toThrow('Enter the address we should reply to')
    expect(() => checkDraft(draft({ contactMethod: 'email', email: '<x>@' }))).toThrow('Enter the address we should reply to')
  })

  it('writes live’s ticket fields, with the email only for "Email me"', () => {
    const f = issueFields('u1', draft({ subject: ' S ', device: 'Chrome on Windows', appVersion: '1.0', plan: 'Free' }), '2026-12-03', 2)
    expect(f).toEqual({ uid: 'u1', day: '2026-12-03', slot: 2, category: 'sync', subject: 'S', body: 'Two games never showed up.', contactMethod: 'chat', status: 'open', device: 'Chrome on Windows', appVersion: '1.0', plan: 'Free' })
    expect(issueFields('u1', draft({ contactMethod: 'email', email: ' a@b.co ' }), '2026-12-03', 1).email).toBe('a@b.co')
  })

  it('a ticket is unread when support replied after the player last looked', () => {
    const t = { lastAdminReplyAt: '2026-12-02T10:00:00Z' } as IssueTicket
    expect(isUnread(t)).toBe(true)
    expect(isUnread({ ...t, lastSeenAt: '2026-12-02T11:00:00Z' })).toBe(false)
    expect(isUnread({} as IssueTicket)).toBe(false)
  })

  it('sorts oldest open first, then in progress, then closed newest first; counts as the admin page does', () => {
    const t = (id: string, status: IssueTicket['status'], createdAt: string, closedAt?: string) => ({ id, status, createdAt, closedAt }) as IssueTicket
    const list = [t('c1', 'closed', '2026-11-01', '2026-12-02T00:00:00Z'), t('o2', 'open', '2026-12-02'), t('p', 'in_progress', '2026-11-01'), t('o1', 'open', '2026-12-01'), t('c2', 'closed', '2026-11-05', '2026-11-20T00:00:00Z')]
    expect(sortTickets(list).map((x) => x.id)).toEqual(['o1', 'o2', 'p', 'c2', 'c1'])
    expect(ticketCounts(list, Date.parse('2026-12-03T00:00:00Z'))).toEqual({ open: 2, inProgress: 1, closed: 2, closedMonth: 1 })
  })
})

describe('LocalTicketService: the player', () => {
  it('submits into the day’s next slot, at most 5 a day', async () => {
    const { s } = service()
    const ids = []
    for (let i = 0; i < ISSUE_LIMITS.perDay; i++) ids.push((await s.submit(draft())).id)
    expect(ids).toEqual([1, 2, 3, 4, 5].map((n) => `me_2026-12-03_${n}`))
    await expect(s.submit(draft())).rejects.toThrow(LIMIT_MESSAGE)
    await expect(s.submit(draft())).rejects.toBeInstanceOf(IssueFailure)
  })

  it('refuses an empty subject or description once cleaned', async () => {
    const { s } = service()
    await expect(s.submit(draft({ subject: ' ​ ' }))).rejects.toThrow('Add a short subject')
    await expect(s.submit(draft({ body: '' }))).rejects.toThrow('Tell us what happened')
  })

  it('lists the player’s own tickets newest first, live', async () => {
    const { s } = service()
    const seen: string[][] = []
    const off = s.watchMine((l) => seen.push(l.map((t) => t.subject)))
    await s.submit(draft({ subject: 'One' }))
    await s.submit(draft({ subject: 'Two' }))
    off()
    expect(seen.at(-1)).toEqual(['Two', 'One'])
    expect(seen[0]).toEqual([])
  })

  it('replies while open, and not once closed until reopened', async () => {
    const { s, auth } = service()
    const t = await s.submit(draft())
    await s.userReply(t.id, ' More detail ')
    expect(first<{ text: string; fromAdmin: boolean }[]>((on) => s.watchMessages(t.id, on))).toMatchObject([{ text: 'More detail', fromAdmin: false }])
    // An admin closes it.
    ;(auth as unknown as { current: unknown }).current = { uid: 'admin-1', email: 'boss@example.com', anonymous: false, admin: true, createdAt: '' }
    await s.setStatus(t, 'closed')
    ;(auth as unknown as { current: unknown }).current = { uid: 'me', anonymous: false, admin: false, createdAt: '' }
    await expect(s.userReply(t.id, 'again')).rejects.toThrow('This issue is closed. Reopen it to reply.')
    await s.reopen(t.id)
    const after = first<IssueTicket | null>((on) => s.watchTicket(t.id, on))
    expect(after).toMatchObject({ status: 'open' })
    await s.userReply(t.id, 'again')
  })

  it('an admin reply sets the unread flag and the ticket’s new-reply mark; opening clears both', async () => {
    const { s, auth } = service()
    const t = await s.submit(draft())
    ;(auth as unknown as { current: unknown }).current = { uid: 'admin-1', email: 'boss@example.com', anonymous: false, admin: true, createdAt: '' }
    await s.adminReply(t, 'Try Player-prev.log')
    ;(auth as unknown as { current: unknown }).current = { uid: 'me', anonymous: false, admin: false, createdAt: '' }
    expect(first<boolean>((on) => s.watchUnread(on))).toBe(true)
    const mine = first<IssueTicket[]>((on) => s.watchMine(on))
    expect(mine[0]).toMatchObject({ status: 'in_progress' })
    expect(isUnread(mine[0])).toBe(true)
    await s.clearUnread()
    await s.markSeen(t.id)
    expect(first<boolean>((on) => s.watchUnread(on))).toBe(false)
    expect(isUnread(first<IssueTicket[]>((on) => s.watchMine(on))[0])).toBe(false)
  })

  it('keeps the player’s tickets in this browser across a reload', async () => {
    const store = memStore()
    await service({ store }).s.submit(draft({ subject: 'Kept' }))
    expect(first<IssueTicket[]>((on) => service({ store }).s.watchMine(on)).map((t) => t.subject)).toEqual(['Kept'])
  })
})

describe('LocalTicketService: demo data never mixes with the player’s', () => {
  it('demo shows the demo player’s seeded tickets (one with a support reply) and the unread flag', () => {
    const { s } = service({ demo: true })
    const mine = first<IssueTicket[]>((on) => s.watchMine(on))
    expect(mine.length).toBeGreaterThanOrEqual(2)
    expect(mine.every((t) => t.uid === DEMO_TICKET_UID)).toBe(true)
    expect(mine.some(isUnread)).toBe(true)
    expect(first<boolean>((on) => s.watchUnread(on))).toBe(true)
  })

  it('a ticket submitted on demo data stays out of the browser’s store and out of the player’s list', async () => {
    const { s, store, setDemo } = service({ demo: true })
    await s.submit(draft({ subject: 'Demo one' }))
    expect([...store.m.values()].join()).not.toContain('Demo one')
    setDemo(false)
    expect(first<IssueTicket[]>((on) => s.watchMine(on))).toEqual([])
    await s.submit(draft({ subject: 'Mine' }))
    setDemo(true)
    expect(first<IssueTicket[]>((on) => s.watchMine(on)).map((t) => t.subject)).not.toContain('Mine')
  })

  it('watchers hear the switch between demo and the player’s data', () => {
    const { s, setDemo } = service({ demo: true })
    const lens: number[] = []
    const off = s.watchMine((l) => lens.push(l.length))
    setDemo(false)
    off()
    expect(lens[0]).toBeGreaterThan(0)
    expect(lens.at(-1)).toBe(0)
  })
})

describe('LocalTicketService: matches the real service', () => {
  it('openTicketCount is null for a player who isn’t an admin (the count query is refused)', async () => {
    expect(await service({ demo: true }).s.openTicketCount()).toBeNull()
  })

  it('another account’s messages read as none', async () => {
    const { s, auth } = service({ admin: true })
    const t = await s.adminStartThread('u7', 'Hello')
    ;(auth as unknown as { current: unknown }).current = { uid: 'me', anonymous: false, admin: false, createdAt: '' }
    expect(first<unknown[]>((on) => s.watchMessages(t.id, on))).toEqual([])
  })

  it('reopening writes only the status (the closed fields stay, as live)', async () => {
    const { s, auth } = service()
    const t = await s.submit(draft())
    ;(auth as unknown as { current: unknown }).current = { uid: 'admin-1', email: 'boss@example.com', anonymous: false, admin: true, createdAt: '' }
    await s.setStatus(t, 'closed')
    ;(auth as unknown as { current: unknown }).current = { uid: 'me', anonymous: false, admin: false, createdAt: '' }
    await s.reopen(t.id)
    expect(first<IssueTicket | null>((on) => s.watchTicket(t.id, on))).toMatchObject({ status: 'open', closedByEmail: 'boss@example.com' })
  })

  it('watchers hear nothing when the deck data changes without a switch between demo and the player’s', () => {
    const { s, source } = service({ demo: true })
    let calls = 0
    const off = s.watchMine(() => calls++)
    source.notify()
    source.notify()
    off()
    expect(calls).toBe(1)
  })
})

describe('LocalTicketService: forgetting', () => {
  it('a deleted account’s tickets leave this browser', async () => {
    const { s, store } = service()
    await s.submit(draft())
    s.forgetLocal()
    expect(store.getItem(TICKETS_KEY)).toBeNull()
    expect(first<IssueTicket[]>((on) => s.watchMine(on))).toEqual([])
  })

  it('Reset Lab data puts the demo tickets back as they were', async () => {
    const { s } = service({ demo: true })
    const before = first<IssueTicket[]>((on) => s.watchMine(on)).length
    await s.submit(draft({ subject: 'Made on demo' }))
    s.resetDemo()
    const after = first<IssueTicket[]>((on) => s.watchMine(on))
    expect(after).toHaveLength(before)
    expect(after.map((t) => t.subject)).not.toContain('Made on demo')
  })
})

describe('LocalTicketService: admins', () => {
  it('refuses every admin call to a player who isn’t one', async () => {
    const { s } = service({ demo: true })
    await expect(s.adminList()).rejects.toThrow(/admins only/i)
    await expect(s.addAdminNote('x', 'n')).rejects.toThrow(/admins only/i)
  })

  it('demo seeds realistic tickets from several accounts: counts, the list, an admin-started thread, notes', async () => {
    const { s } = service({ demo: true, admin: true })
    const list = await s.adminList()
    expect(new Set(list.map((t) => t.uid)).size).toBeGreaterThanOrEqual(3)
    expect(list.some((t) => t.fromSupport)).toBe(true)
    expect(list.some((t) => t.contactMethod === 'email' && t.email)).toBe(true)
    expect(list.map((t) => t.status)).toEqual(sortTickets(list).map((t) => t.status))
    const counts = await s.adminCounts()
    expect(counts.open + counts.inProgress).toBe(await s.openTicketCount())
    const withNotes = await Promise.all(list.map((t) => s.adminNotes(t.id)))
    expect(withNotes.some((n) => n.length > 0)).toBe(true)
  })

  it('replies, marks replied, changes status (who closed it), removes, notes and deletes', async () => {
    const { s } = service({ demo: false, admin: true })
    // A player's ticket (made as that player through the same store).
    const t = await s.submit(draft())
    await s.adminReply(t, 'On it')
    let cur = (await s.adminList())[0]
    expect(cur.status).toBe('in_progress')
    await s.setStatus(cur, 'closed')
    cur = (await s.adminList())[0]
    expect(cur).toMatchObject({ status: 'closed', closedByEmail: 'boss@example.com' })
    await s.setStatus(cur, 'open')
    cur = (await s.adminList())[0]
    expect(cur.closedByEmail).toBeUndefined()
    await s.markReplied(cur)
    expect((await s.adminList())[0].status).toBe('in_progress')
    await s.setRemoved([cur], true)
    expect((await s.adminList())[0]).toMatchObject({ removed: true, removedBy: 'boss@example.com' })
    const note = await s.addAdminNote(cur.id, '  Checked the log ')
    expect(note).toMatchObject({ text: 'Checked the log', authorEmail: 'boss@example.com', authorUid: 'admin-1' })
    await expect(s.addAdminNote(cur.id, ' ')).rejects.toThrow('Write a note first.')
    await s.deleteAdminNote(cur.id, note.id)
    expect(await s.adminNotes(cur.id)).toEqual([])
    await s.deleteTickets([cur])
    expect(await s.adminList()).toEqual([])
  })

  it('starts a thread with a player, and finds the open one again', async () => {
    const { s } = service({ admin: true })
    expect(await s.openAdminThread('u7')).toBeNull()
    const t = await s.adminStartThread('u7', 'Hi, a quick question about your sync')
    expect(t).toMatchObject({ uid: 'u7', fromSupport: true, subject: 'Message from support', status: 'in_progress' })
    expect((await s.openAdminThread('u7'))?.id).toBe(t.id)
    expect(await s.userTickets('u7')).toHaveLength(1)
  })
})

describe('deferredTickets (the backend loads later)', () => {
  it('forwards calls and watches once the real service arrives; a watch stopped early never starts', async () => {
    const { s } = service()
    let resolve!: (t: TicketService) => void
    const d = deferredTickets(new Promise<TicketService>((r) => { resolve = r }))
    const seen: number[] = []
    const off = d.watchMine((l) => seen.push(l.length))
    const never: number[] = []
    d.watchMine((l) => never.push(l.length))()
    const sent = d.submit(draft())
    resolve(s)
    await sent
    expect(seen.at(-1)).toBe(1)
    expect(never).toEqual([])
    off()
  })
})
