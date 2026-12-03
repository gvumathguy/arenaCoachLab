import { describe, expect, it } from 'vitest'
import prodHosting from '../../firebase.prod.json'
import pkg from '../../package.json'
import { buildDefines, buildTarget, pageHtml } from '../../scripts/buildTarget'
import { BACKEND_ON, PRODUCTION } from './build'
import { CONFIG } from './config'
import { LIVE_WEB_CONFIG, backendSetup, backendTargetFor, checkStart } from './services/backend/firebaseConfig'
import { navFor, navGroupsFor } from '../features/shell/nav'

describe('the build switch', () => {
  it('is the Lab test build by default (tests run without the defines)', () => {
    expect(PRODUCTION).toBe(false)
    expect(BACKEND_ON).toBe(false)
    expect(CONFIG.backend).toBe(false)
    expect(CONFIG.backendTarget).toBe('emulator')
    expect(CONFIG.siteMoved).toBe(false)
    expect(CONFIG.accountSync).toBe(false)
  })

  it('reads only SITE_TARGET=production and LAB_BACKEND=on', () => {
    expect(buildTarget({})).toEqual({ production: false, backend: false })
    expect(buildTarget({ SITE_TARGET: 'staging', LAB_BACKEND: '1' })).toEqual({ production: false, backend: false })
    expect(buildTarget({ SITE_TARGET: 'production', LAB_BACKEND: 'on' })).toEqual({ production: true, backend: true })
    expect(buildDefines({ production: true, backend: false })).toEqual({ __LAB_PRODUCTION__: 'true', __LAB_BACKEND__: 'false' })
  })

  it('npm run build:prod builds production with the backend on', () => {
    expect(pkg.scripts['build:prod']).toContain('SITE_TARGET=production')
    expect(pkg.scripts['build:prod']).toContain('LAB_BACKEND=on')
    expect(pkg.scripts.build).not.toMatch(/SITE_TARGET|LAB_BACKEND/)
  })

  it('drops Lab-only blocks and the "Lab" in titles from the production pages only', () => {
    const html = '<title>Arena Coach Lab · app</title><p>Free.<!--lab:start--> Lab build.<!--lab:end--></p>'
    expect(pageHtml(html, true)).toBe('<title>Arena Coach · app</title><p>Free.</p>')
    expect(pageHtml(html, false)).toBe('<title>Arena Coach Lab · app</title><p>Free. Lab build.</p>')
  })

  it('hides the Brain page and the Lab group in production', () => {
    expect(navFor(false, false).some((n) => n.id === 'brain')).toBe(true)
    expect(navFor(true, true).some((n) => n.id === 'brain')).toBe(false)
    expect(navGroupsFor(true).some((g) => g.id === 'lab')).toBe(false)
    expect(navGroupsFor(false).some((g) => g.id === 'lab')).toBe(true)
  })
})

describe('the live backend target', () => {
  it('is selected only by a production build with the backend on', () => {
    expect(backendTargetFor({ production: true, backend: true })).toBe('live')
    expect(backendTargetFor({ production: true, backend: false })).toBe('emulator')
    expect(backendTargetFor({ production: false, backend: true })).toBe('emulator')
    expect(backendTargetFor({ production: false, backend: false })).toBe('emulator')
  })

  it('uses the live web config without emulators, only in production', () => {
    const live = backendSetup('live', undefined, true)
    expect(live.options.projectId).toBe(LIVE_WEB_CONFIG.projectId)
    expect(live.emulators).toBeNull()
    expect(() => checkStart('live', live, true)).not.toThrow()
    expect(() => checkStart('live', live, false)).toThrow(/production build only/)
    expect(() => backendSetup('live', undefined, false)).toThrow(/production build only/)
  })

  it('keeps the emulator checks', () => {
    const emu = backendSetup('emulator')
    expect(() => checkStart('emulator', emu)).not.toThrow()
    expect(() => checkStart('emulator', { ...emu, emulators: null })).toThrow(/needs the emulators/)
    expect(() => checkStart('emulator', backendSetup('live', undefined, true), true)).toThrow(/demo project/)
    expect(() => checkStart('live', emu, true)).toThrow(/live project/)
  })
})

describe('firebase.prod.json', () => {
  const site = prodHosting.hosting[0]
  it('serves the production build at the root with no noindex header', () => {
    expect(site.public).toBe('dist-prod')
    expect(JSON.stringify(site)).not.toContain('X-Robots-Tag')
  })
  it('keeps the share previews on shareMeta and the old /app links', () => {
    const fns = site.rewrites.filter((r) => 'function' in r).map((r) => r.source)
    expect(fns).toEqual(['/p/**', '/og/p/**', '/l/**', '/og/l/**'])
    expect(site.rewrites).toContainEqual({ source: '/app/**', destination: '/link.html' })
  })
})
