import { expect, it } from 'vitest'
import { DEFAULT_SETTINGS, LocalSettingsStore } from './settingsStore'

it.each(['[1,2]', '"text"', '7', 'null', 'true', '{broken'])('ignores a saved value that is not a plain object (%s)', (raw) => {
  localStorage.setItem('acl-settings', raw)
  expect(new LocalSettingsStore().get()).toEqual(DEFAULT_SETTINGS)
})

it('reads a saved object and re-checks the values with a fixed shape', () => {
  localStorage.setItem('acl-settings', JSON.stringify({ autoSync: false, seasonDay: 99, displaySize: 'huge', discordName: '<b>', highlightClickable: 'yes' }))
  expect(new LocalSettingsStore().get()).toMatchObject({ autoSync: false, seasonDay: 28, displaySize: 'auto', discordName: '', highlightClickable: false })
})
