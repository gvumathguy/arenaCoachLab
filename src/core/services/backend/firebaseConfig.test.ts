import { describe, expect, it } from 'vitest'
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
    expect(s.emulators).toEqual({ auth: 'http://127.0.0.1:9099', firestore: { host: '127.0.0.1', port: 8080 }, functions: { host: '127.0.0.1', port: 5001 } })
  })

  it('refuses every target but the emulator', () => {
    expect(() => backendSetup('production')).toThrow(/emulator only/i)
    expect(() => backendSetup('staging')).toThrow(/emulator only/i)
  })
})
