import { expect, it } from 'vitest'
import { versionLabel } from './version'

it('shows the build id as a date and time in UTC', () => {
  expect(versionLabel('2026-12-02T14:03:22.123Z')).toBe('2026.12.02 (build 14:03 UTC)')
})

it('says so when there is no build id (dev, tests)', () => {
  expect(versionLabel(undefined)).toBe('dev')
  expect(versionLabel('')).toBe('dev')
})

it('shows an id it cannot read as it is', () => {
  expect(versionLabel('abc1234')).toBe('abc1234')
})
