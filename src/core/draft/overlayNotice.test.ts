import { expect, it } from 'vitest'
import { syncProblemText } from '../syncProblems'
import { overlayNotice } from './overlayNotice'

it('says nothing while the log is followed, whatever is known about Detailed Logs', () => {
  expect(overlayNotice('watching', true)).toBeNull()
  expect(overlayNotice('watching', null)).toBeNull()
  expect(overlayNotice('idle', false)).toBeNull()
})

it('Detailed Logs off: says packs are not being logged, with the steps', () => {
  const n = overlayNotice('watching', false)!
  expect(n.title).toBe('Detailed Logs is off in Arena')
  expect(n.body).toMatch(/Options › Account › check Detailed Logs \(Plugin Support\), then restart Arena\./)
  expect(n.fix).toBeUndefined()
})

it('no folder, or the browser wants the OK again: each with its own fix', () => {
  expect(overlayNotice('no-source', null)).toMatchObject({ title: 'No log folder connected', fix: 'connect' })
  expect(overlayNotice('needs-permission', null)).toMatchObject({ title: 'Chrome needs your OK again', fix: 'reconnect' })
  expect(overlayNotice('failed', null)).toMatchObject({ fix: 'reconnect' })
})

it('folder problems use Sync\'s own words', () => {
  for (const p of ['no-log', 'stuck', 'denied'] as const) {
    expect(overlayNotice(p, null, { folder: 'MTGA', mac: false })).toEqual({ ...syncProblemText(p, { folder: 'MTGA', mac: false }), fix: 'connect' })
  }
  expect(overlayNotice('no-log', null, { folder: 'MTGA Logs', mac: true })?.body).toContain('MTGA Logs')
})
