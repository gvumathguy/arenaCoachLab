import { describe, expect, it } from 'vitest'
import { LocalAuthService } from './accountService'
import { ADMINS_ONLY, BlockedDirectory, FakeAdminService } from './adminService'
import { deferredAdmin } from './deferredAdmin'
import { LocalTicketService } from './ticketService'
import { presetRange } from '../admin/health'
import type { Broadcast } from '../admin/model'

function memStore() {
  const m = new Map<string, string>()
  return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v), removeItem: (k: string) => void m.delete(k) }
}
async function setup(asAdmin = true) {
  const auth = new LocalAuthService()
  await auth.createAccount(asAdmin ? 'admin@arenacoach.lab' : 'p@example.com', 'longpassword')
  const tickets = new LocalTicketService({ auth, isDemo: () => true })
  const store = memStore()
  return { auth, tickets, store, admin: new FakeAdminService({ auth, tickets, store }) }
}

describe('FakeAdminService', () => {
  it('refuses every admin call to a non-admin', async () => {
    const { admin } = await setup(false)
    await expect(admin.load()).rejects.toThrow(ADMINS_ONLY)
    await expect(admin.setBlocked('u001', true)).rejects.toThrow(ADMINS_ONLY)
    await expect(admin.listAccounts()).rejects.toThrow(ADMINS_ONLY)
    await expect(admin.sendBroadcast('hi')).rejects.toThrow(ADMINS_ONLY)
  })

  it('loads a realistic dashboard: live counts and the pipeline’s docs', async () => {
    const { admin } = await setup()
    const d = await admin.load()
    expect(d.live.registered).toBe(140)
    expect(d.live.onlineNow).toBeGreaterThan(0)
    expect(Object.keys(d.stats).sort()).toEqual(['abuse', 'coach', 'games', 'health', 'subscriptions', 'traffic', 'users'])
  })

  it('sends a broadcast kept in this browser, watched live, and takes it down', async () => {
    const { admin, auth, tickets, store } = await setup()
    const seen: (Broadcast | null)[] = []
    const off = admin.watchBroadcast((b) => seen.push(b))
    await admin.sendBroadcast('  Maintenance at 18:00 UTC  ')
    expect(seen.at(-1)?.message).toBe('Maintenance at 18:00 UTC')
    await expect(admin.sendBroadcast(' ')).rejects.toThrow()
    // a reload in the same browser still has it
    const again = new FakeAdminService({ auth, tickets, store })
    let b: Broadcast | null = null
    again.watchBroadcast((x) => (b = x))
    expect(b).toMatchObject({ message: 'Maintenance at 18:00 UTC' })
    await admin.clearBroadcast()
    expect(seen.at(-1)).toBeNull()
    off()
  })

  it('blocks with a reason, never the admin, unblocks; Find a player; accounts in pages', async () => {
    const { admin, auth } = await setup()
    await admin.setBlocked('u002', true, 'Spam')
    expect((await admin.blockedList()).map((b) => b.uid)).toContain('u002')
    await expect(admin.setBlocked(auth.user()!.uid, true)).rejects.toThrow(/own account/)
    await admin.setBlocked('u002', false)
    expect((await admin.blockedList()).map((b) => b.uid)).not.toContain('u002')
    expect(await admin.findPlayer('ASH0@example.com')).toMatchObject({ uid: 'u001' })
    expect(await admin.findPlayer('nobody@example.com')).toBeNull()
    await expect(admin.findPlayer('nope')).rejects.toThrow('Enter a full email address.')
    const p1 = await admin.listAccounts()
    expect(p1.accounts).toHaveLength(100)
    const p2 = await admin.listAccounts(p1.next)
    expect(p2.accounts).toHaveLength(40)
    expect(p2.next).toBeUndefined()
  })

  it('pages crash reports in a range and saves crash issue states and settings', async () => {
    const { admin } = await setup()
    const range = presetRange('allTime', Date.now())
    const c = await admin.countHealth(range)
    const first = await admin.crashPage(range, 10)
    expect(first.items).toHaveLength(10)
    const rest = await admin.crashPage(range, 200, first.cursor)
    expect(first.items.length + rest.items.length).toBe(c.crashes)
    await admin.saveCrashIssues({ '0123456789abcdef': { state: 'in_works', note: 'on it', closedBuild: '', regressed: false } })
    expect((await admin.crashIssues(['0123456789abcdef']))['0123456789abcdef']).toMatchObject({ state: 'in_works', note: 'on it' })
    await admin.saveErrorMonitoring({ enabled: false, sampleRate: 10, alertDiscord: false, alertEmail: true }, { discordWebhook: '', email: ' me@x.com ' })
    expect(await admin.errorMonitoring()).toMatchObject({ settings: { enabled: false, sampleRate: 10 }, targets: { email: 'me@x.com' } })
    await admin.saveLadderWebhooks({ results: ' https://discord.com/api/webhooks/1/a ', created: '' })
    expect((await admin.ladderWebhooks()).results).toBe('https://discord.com/api/webhooks/1/a')
  })

  it('signs a player out on every device and tells the page about new issues', async () => {
    const { admin } = await setup()
    await admin.forceSignOut('u003')
    expect(admin.signedOut).toEqual(['u003'])
    const got: string[] = []
    const off = admin.watchIssues((i) => got.push(i.label))
    admin.pushIssue({ kind: 'crash', id: 'x', label: 'New crash: boom' })
    off()
    admin.pushIssue({ kind: 'crash', id: 'y', label: 'New crash: again' })
    expect(got).toEqual(['New crash: boom'])
  })
})

describe('BlockedDirectory', () => {
  it('reads the list once and keeps it current with blocks', async () => {
    const { admin, auth } = await setup()
    const dir = new BlockedDirectory(admin, () => auth.user()?.uid)
    let n = 0
    dir.subscribe(() => n++)
    await dir.ensureLoaded()
    expect(dir.isBlocked('u019')).toBe(true)
    await dir.block('u005', 'x')
    expect(dir.isBlocked('u005')).toBe(true)
    await dir.unblock('u005')
    expect(dir.isBlocked('u005')).toBe(false)
    await expect(dir.block(auth.user()!.uid, '')).rejects.toThrow(/own account/)
    expect(n).toBeGreaterThanOrEqual(3)
  })
})

describe('deferredAdmin', () => {
  it('waits for the backend for calls and starts watches when it arrives', async () => {
    const { admin } = await setup()
    let resolve!: (a: FakeAdminService) => void
    const d = deferredAdmin(new Promise((r) => (resolve = r)))
    const seen: unknown[] = []
    d.watchBroadcast((b) => seen.push(b))
    const loading = d.load()
    resolve(admin)
    expect((await loading).live.registered).toBe(140)
    expect(seen).toEqual([null])
  })

  it('a backend that fails to start fails the calls and tells watchOnline', async () => {
    const d = deferredAdmin(Promise.reject(new Error('no backend')))
    await expect(d.load()).rejects.toThrow('no backend')
    const err = await new Promise<Error>((r) => d.watchOnline(() => {}, r))
    expect(err.message).toBe('no backend')
  })
})
