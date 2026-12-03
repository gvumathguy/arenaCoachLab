import { describe, expect, it, vi } from 'vitest'
import emulatorConfig from '../../../../backend/firebase.emulator.json?raw'
import { GatewayError, withTimeout } from './gateway'
import { CONFIG } from '../../config'
import { EMULATOR_PROJECT, LIVE_WEB_CONFIG, backendSetup } from './firebaseConfig'

describe('backend config', () => {
  it('ships with the backend off', () => {
    expect(CONFIG.backend).toBe(false)
    expect(CONFIG.backendTarget).toBe('emulator')
  })

  it('points the emulator target at a demo project on this machine, never the live one', () => {
    const s = backendSetup('emulator')
    expect(s.options.projectId).toBe(EMULATOR_PROJECT)
    expect(s.options.projectId.startsWith('demo-')).toBe(true)
    expect(JSON.stringify(s)).not.toContain(LIVE_WEB_CONFIG.projectId)
    expect(JSON.stringify(s)).not.toContain(LIVE_WEB_CONFIG.apiKey)
    expect(s.emulators).toEqual({ auth: 'http://127.0.0.1:9099', firestore: { host: '127.0.0.1', port: 8080 }, functions: { host: '127.0.0.1', port: 5001 }, database: { host: '127.0.0.1', port: 9000 } })
    // The Realtime Database URL names the demo project's instance (the SDK is pointed at the emulator before use).
    expect(s.options.databaseURL).toBe('https://demo-arenacoach-default-rtdb.firebaseio.com')
    expect(s.options.databaseURL).not.toContain(LIVE_WEB_CONFIG.databaseURL)
  })

  it('refuses every target but the emulator outside a production build', () => {
    expect(() => backendSetup('live')).toThrow(/production build only/i)
    expect(() => backendSetup('staging')).toThrow(/emulator or live only/i)
  })
})

describe('withTimeout', () => {
  it('passes the answer through when it comes in time', async () => {
    await expect(withTimeout(Promise.resolve(7), 1000, 'Reading')).resolves.toBe(7)
    await expect(withTimeout(Promise.reject(new Error('no')), 1000, 'Reading')).rejects.toThrow('no')
  })

  it('fails with a retry message when the answer never comes', async () => {
    vi.useFakeTimers()
    try {
      const p = withTimeout(new Promise(() => {}), 5000, 'Reading your account')
      const seen = p.catch((e: unknown) => e)
      await vi.advanceTimersByTimeAsync(5000)
      const e = await seen
      expect(e).toBeInstanceOf(GatewayError)
      expect((e as GatewayError).code).toBe('timeout')
      expect((e as GatewayError).message).toBe('Reading your account took too long. Check your connection and try again.')
    } finally {
      vi.useRealTimers()
    }
  })
})

describe('the emulator config can never deploy (backend/firebase.emulator.json)', () => {
  const config = JSON.parse(emulatorConfig) as {
    firestore: { predeploy?: string[] }
    database?: unknown
    functions: { predeploy?: string[] }[]
    hosting?: unknown
  }
  const failsDeploy = (hooks: string[] | undefined) => {
    expect(hooks?.length).toBeGreaterThan(0)
    expect(hooks!.join(' ')).toMatch(/emulator only/)
    expect(hooks![0]).toMatch(/exit 1\s*$/)
  }

  it('fails `firebase deploy` for the rules before anything is uploaded', () => failsDeploy(config.firestore.predeploy))
  // The Realtime Database rules are loaded by the emulator tests themselves (admin.emu.ts), so the config names none to deploy.
  it('names no Realtime Database rules (nothing to deploy)', () => expect(config.database).toBeUndefined())
  it('fails `firebase deploy` for the functions stand-in before anything is uploaded', () => {
    expect(config.functions.length).toBeGreaterThan(0)
    for (const f of config.functions) failsDeploy(f.predeploy)
  })
  it('has no Hosting entry', () => expect(config.hosting).toBeUndefined())
})

