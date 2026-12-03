import { describe, expect, it } from 'vitest'
import { DEFAULT_SETTINGS, LocalSettingsStore, type Settings, type SettingsStore } from '../settingsStore'
import { AccountSettings } from './accountSettings'
import { BackendAuthService } from './backendAuthService'
import { FakeAuthGateway, MemoryPlayerCloud } from './fakes'

const flush = async () => { for (let i = 0; i < 10; i++) await Promise.resolve() }

async function setup(opts: { user?: Record<string, unknown>; failRead?: boolean; blocked?: () => boolean } = {}) {
  localStorage.clear()
  const gateway = new FakeAuthGateway()
  gateway.restore({ uid: 'u1', email: 'p@example.com', anonymous: false, emailVerified: true, providers: ['password'] })
  const cloud = new MemoryPlayerCloud()
  if (opts.user) cloud.seed('u1', { user: opts.user })
  cloud.failNextProfile = opts.failRead ?? false
  const auth = new BackendAuthService(Promise.resolve(gateway))
  await auth.ready()
  const settings = new LocalSettingsStore()
  const account = new AccountSettings({ cloud: Promise.resolve(cloud), auth, settings, blocked: opts.blocked })
  await flush()
  return { cloud, auth, settings, account }
}

describe('AccountSettings: what the live app keeps on the account (users/{uid})', () => {
  it('reads the Discord name from the account', async () => {
    const { settings, account } = await setup({ user: { discord: 'lumen_vale' } })
    expect(account.ready()).toBe(true)
    expect(settings.get().discordName).toBe('lumen_vale')
  })

  it('saves a Discord name set here to the account, and removes it when cleared', async () => {
    const { settings, cloud } = await setup()
    settings.set({ discordName: 'quietfox' })
    await flush()
    expect(cloud.userDoc('u1')?.discord).toBe('quietfox')
    settings.set({ discordName: '' })
    await flush()
    expect(cloud.userDoc('u1')).not.toHaveProperty('discord')
  })

  it('an account that has seen the tutorial (or synced, for older accounts) never shows it again here', async () => {
    const seen = await setup({ user: { tutorialSeenAt: '2026-11-01T00:00:00.000Z' } })
    expect(seen.settings.get().showTutorial).toBe(false)
    const synced = await setup({ user: { lastLogSyncAt: '2026-11-01T00:00:00.000Z' } })
    expect(synced.settings.get().showTutorial).toBe(false)
  })

  it('a new account gets the tutorial even in a browser that finished it for another account', async () => {
    localStorage.setItem('acl-settings', JSON.stringify({ showTutorial: false }))
    const gateway = new FakeAuthGateway()
    gateway.restore({ uid: 'new', email: 'n@example.com', anonymous: false, emailVerified: false, providers: ['password'] })
    const auth = new BackendAuthService(Promise.resolve(gateway))
    await auth.ready()
    const settings = new LocalSettingsStore()
    new AccountSettings({ cloud: Promise.resolve(new MemoryPlayerCloud()), auth, settings })
    await flush()
    expect(settings.get().showTutorial).toBe(true)
  })

  it('finishing the tutorial marks it seen on the account (tutorialDone, tutorialSeenAt), once', async () => {
    const { settings, cloud } = await setup()
    settings.set({ showTutorial: false })
    await flush()
    expect(cloud.userDoc('u1')).toMatchObject({ tutorialDone: true, tutorialSeenAt: 'server-time' })
    // Replaying it from Settings is this browser's business (as live): nothing written.
    const before = JSON.stringify(cloud.userDoc('u1'))
    settings.set({ showTutorial: true })
    settings.set({ showTutorial: false })
    await flush()
    expect(JSON.stringify(cloud.userDoc('u1'))).toBe(before)
  })

  it('theme, season day and display size stay on this device, as in the live app', async () => {
    const { settings, cloud } = await setup()
    settings.set({ theme: 'light', seasonDay: 5, displaySize: 'p130', highlightClickable: true })
    await flush()
    expect(cloud.userDoc('u1') ?? {}).not.toHaveProperty('theme')
    expect(JSON.stringify(cloud.userDoc('u1') ?? {})).not.toMatch(/seasonDay|displaySize|highlight/)
  })

  it('an unreadable account opens no tutorial and writes nothing over it', async () => {
    const { settings, account, cloud } = await setup({ user: { discord: 'kept_name' }, failRead: true })
    expect(account.ready()).toBe(true)
    expect(settings.get().showTutorial).toBe(false)
    settings.set({ seasonDay: 3 })
    await flush()
    expect(cloud.userDoc('u1')?.discord).toBe('kept_name')
  })

  it('after a failed read, adopts nothing of this browser and writes no Discord name until a read succeeds', async () => {
    localStorage.clear()
    localStorage.setItem('acl-settings', JSON.stringify({ discordName: 'browser_name' }))
    const gateway = new FakeAuthGateway()
    gateway.restore({ uid: 'u1', email: 'p@example.com', anonymous: false, emailVerified: true, providers: ['password'] })
    const cloud = new MemoryPlayerCloud()
    cloud.seed('u1', { user: { discord: 'kept_name' } })
    cloud.failNextProfile = true
    const auth = new BackendAuthService(Promise.resolve(gateway))
    await auth.ready()
    const settings = new LocalSettingsStore()
    new AccountSettings({ cloud: Promise.resolve(cloud), auth, settings })
    await flush()
    settings.set({ discordName: 'typed_later' })
    await flush()
    expect(cloud.userDoc('u1')?.discord).toBe('kept_name')
  })

  it('cleans a Discord name before saving it, and never saves one that isn’t a username (whatever the settings store lets through)', async () => {
    localStorage.clear()
    const gateway = new FakeAuthGateway()
    gateway.restore({ uid: 'u1', email: 'p@example.com', anonymous: false, emailVerified: true, providers: ['password'] })
    const cloud = new MemoryPlayerCloud()
    cloud.seed('u1', { user: { discord: 'kept_name' } })
    const auth = new BackendAuthService(Promise.resolve(gateway))
    await auth.ready()
    // A store that keeps what it is given as it is (the app's own cleans too).
    let value: Settings = { ...DEFAULT_SETTINGS }
    const fns = new Set<() => void>()
    const settings: SettingsStore = { get: () => value, set: (p) => { value = { ...value, ...p }; fns.forEach((f) => f()) }, reset() {}, subscribe: (f) => { fns.add(f); return () => fns.delete(f) } }
    new AccountSettings({ cloud: Promise.resolve(cloud), auth, settings })
    await flush()
    settings.set({ discordName: '  @quiet.fox ' })
    await flush()
    expect(cloud.userDoc('u1')?.discord).toBe('quiet.fox')
    settings.set({ discordName: 'not a name!' })
    await flush()
    expect(cloud.userDoc('u1')?.discord).toBe('quiet.fox')
  })

  it('signing out takes the account’s Discord name off this browser', async () => {
    const { settings, auth } = await setup({ user: { discord: 'lumen_vale' } })
    auth.signOut()
    await flush()
    expect(settings.get().discordName).toBe('')
  })

  it('a blocked account writes nothing', async () => {
    const { settings, cloud } = await setup({ blocked: () => true })
    settings.set({ discordName: 'quietfox', showTutorial: false })
    await flush()
    expect(cloud.userDoc('u1') ?? {}).not.toHaveProperty('discord')
    expect(cloud.userDoc('u1') ?? {}).not.toHaveProperty('tutorialDone')
  })
})
