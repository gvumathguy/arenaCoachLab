import { act, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { LocalSettingsStore } from '../../core/services/settingsStore'
import { createFakeServices } from '../../core/services/appServices'
import { AccountSettings } from '../../core/services/backend/accountSettings'
import { MemoryPlayerCloud } from '../../core/services/backend/fakes'
import { resetThemeCache } from '../../hooks/useTheme'
import { renderApp } from '../../test/renderApp'

const html = document.documentElement

afterEach(() => {
  vi.restoreAllMocks()
  resetThemeCache()
  html.removeAttribute('data-theme')
  html.removeAttribute('data-highlight-clickable')
  html.style.removeProperty('zoom')
  html.style.removeProperty('--ui-scale')
})

/** An OS colour scheme the test can change, as `matchMedia('(prefers-color-scheme: light)')`. */
function fakeOsTheme(light: boolean) {
  const listeners = new Set<() => void>()
  const state = { light }
  vi.spyOn(window, 'matchMedia').mockImplementation((query: string) => ({
    get matches() { return query.includes('prefers-color-scheme: light') ? state.light : false },
    media: query, onchange: null,
    addEventListener: (_: string, fn: () => void) => { listeners.add(fn) },
    removeEventListener: (_: string, fn: () => void) => { listeners.delete(fn) },
    addListener() {}, removeListener() {}, dispatchEvent: () => false,
  }) as unknown as MediaQueryList)
  return { set(next: boolean) { state.light = next; act(() => listeners.forEach((fn) => fn())) } }
}

function resizeTo(width: number, height: number) {
  act(() => {
    Object.defineProperty(window, 'innerWidth', { configurable: true, value: width })
    Object.defineProperty(window, 'innerHeight', { configurable: true, value: height })
    window.dispatchEvent(new Event('resize'))
  })
}

describe('Settings › Appearance', () => {
  it('System follows the OS, now and when it changes, and is remembered', async () => {
    const os = fakeOsTheme(true)
    renderApp('/app/settings')
    const group = await screen.findByRole('radiogroup', { name: 'Theme' })
    expect(within(group).getAllByRole('radio').map((r) => r.textContent)).toEqual(['Dark', 'Light', 'System'])
    expect(html.dataset.theme).toBe('dark')

    await userEvent.click(within(group).getByRole('radio', { name: 'System' }))
    expect(within(group).getByRole('radio', { name: 'System' })).toHaveAttribute('aria-checked', 'true')
    expect(html.dataset.theme).toBe('light')
    expect(localStorage.getItem('acl-theme')).toBe('system')

    os.set(false)
    expect(html.dataset.theme).toBe('dark')

    await userEvent.click(within(group).getByRole('radio', { name: 'Light' }))
    expect(html.dataset.theme).toBe('light')
    expect(localStorage.getItem('acl-theme')).toBe('light')
  })

  it('the top bar toggle leaves System for the other theme', async () => {
    fakeOsTheme(true)
    localStorage.setItem('acl-theme', 'system')
    resetThemeCache()
    renderApp('/app/settings')
    await userEvent.click(await screen.findByRole('button', { name: 'Switch to dark theme' }))
    expect(html.dataset.theme).toBe('dark')
    expect(localStorage.getItem('acl-theme')).toBe('dark')
  })

  it('Display size draws everything at the chosen size and is remembered', async () => {
    resizeTo(1920, 1080)
    renderApp('/app/settings')
    const select = await screen.findByRole('combobox', { name: 'Display size' })
    expect(within(select).getAllByRole('option').map((o) => o.textContent)).toEqual(['Auto', '90%', '100%', '115%', '130%', '150%'])
    expect(select).toHaveValue('auto')
    expect(screen.getByText('Auto: larger on big monitors. Now 115%.')).toBeInTheDocument()
    expect(html.style.getPropertyValue('zoom')).toBe('1.15')

    await userEvent.selectOptions(select, '150%')
    expect(html.style.getPropertyValue('zoom')).toBe('1.5')
    expect(html.style.getPropertyValue('--ui-scale')).toBe('1.5')
    expect(screen.getByText('Everything at 150% on this device.')).toBeInTheDocument()
    expect(new LocalSettingsStore().get().displaySize).toBe('p150')

    // A narrower window can't take 150% without squeezing the layout.
    resizeTo(1280, 800)
    expect(html.style.getPropertyValue('zoom')).toBe('1.42')
    expect(screen.getByText('Everything at 142% on this device.')).toBeInTheDocument()
    resizeTo(1024, 768)
  })

  it('Highlight clickable items outlines cards that open something, and is remembered', async () => {
    renderApp('/app/settings')
    const box = await screen.findByRole('checkbox', { name: /Highlight clickable items/ })
    expect(box).not.toBeChecked()
    expect(html).not.toHaveAttribute('data-highlight-clickable')
    await userEvent.click(box)
    expect(html).toHaveAttribute('data-highlight-clickable')
    expect(new LocalSettingsStore().get().highlightClickable).toBe(true)
    await userEvent.click(box)
    expect(html).not.toHaveAttribute('data-highlight-clickable')
  })
})

describe('Settings › Season', () => {
  it('saves the day my season starts on and shows the season it gives', async () => {
    renderApp('/app/settings')
    const select = await screen.findByRole('combobox', { name: 'My season starts on' })
    expect(within(select).getAllByRole('option')).toHaveLength(28)
    expect(select).toHaveValue('1')
    const before = screen.getByTestId('season-now').textContent
    await userEvent.selectOptions(select, 'the 15th')
    expect(new LocalSettingsStore().get().seasonDay).toBe(15)
    expect(screen.getByTestId('season-now').textContent).toMatch(/^This season: .+ to .+\.$/)
    expect(screen.getByTestId('season-now').textContent).not.toBe(before)
    // The at-a-glance row follows.
    expect(screen.getByRole('list', { name: 'Settings at a glance' })).toHaveTextContent('Season starts the 15th')
  })
})

describe('Settings › At a glance', () => {
  it('says the page’s state before its boxes', async () => {
    renderApp('/app/settings')
    const glance = await screen.findByRole('list', { name: 'Settings at a glance' })
    const items = within(glance).getAllByRole('listitem').map((li) => li.textContent)
    expect(items).toEqual(expect.arrayContaining(['Auto size', 'Season starts the 1st', 'Log: not connected', 'Demo data']))
    expect(items[0]).toMatch(/^(Dark|Light|System theme)$/)
  })
})

describe('Settings › Discord', () => {
  it('saves a cleaned Discord name on this device, refuses what is not one, and removes it', async () => {
    renderApp('/app/settings')
    const field = await screen.findByRole('textbox', { name: 'Discord username' })
    expect(screen.getByTestId('discord-status')).toHaveTextContent('Add your Discord name so ladder opponents can find you.')

    await userEvent.type(field, 'not a name!')
    await userEvent.click(screen.getByRole('button', { name: 'Connect' }))
    expect(screen.getByRole('alert')).toHaveTextContent('That is not a Discord name. Use your username, like arena.player or arena_player.')
    expect(new LocalSettingsStore().get().discordName).toBe('')

    await userEvent.clear(field)
    await userEvent.type(field, '  @arena.player{Enter}')
    expect(screen.getByTestId('discord-status')).toHaveTextContent('Connected as arena.player.')
    expect(field).toHaveValue('arena.player')
    expect(screen.queryByRole('alert')).toBeNull()
    expect(new LocalSettingsStore().get().discordName).toBe('arena.player')

    await userEvent.clear(field)
    await userEvent.click(screen.getByRole('button', { name: 'Update' }))
    expect(screen.getByRole('status', { name: 'Discord' })).toHaveTextContent('Discord name removed.')
    expect(new LocalSettingsStore().get().discordName).toBe('')
  })

  it('with the backend on, says the name is saved to the account', async () => {
    const base = createFakeServices()
    const accountSettings = new AccountSettings({ cloud: Promise.resolve(new MemoryPlayerCloud()), auth: base.auth, settings: base.settings })
    renderApp('/app/settings', { ...base, accountSettings })
    const field = await screen.findByRole('textbox', { name: 'Discord username' })
    expect(screen.getByTestId('discord-status')).toHaveTextContent('Saved to your account.')
    expect(screen.getByTestId('discord-status')).not.toHaveTextContent('on this device')
    await userEvent.type(field, 'arena.player{Enter}')
    expect(screen.getByTestId('discord-status')).toHaveTextContent('Connected as arena.player. Saved to your account.')
    expect(screen.getByRole('status', { name: 'Discord' })).toHaveTextContent('Discord name saved to your account.')
  })

  it('never shows a saved value that is not a Discord name', async () => {
    localStorage.setItem('acl-settings', JSON.stringify({ discordName: '<img src=x>' }))
    renderApp('/app/settings')
    expect(await screen.findByRole('textbox', { name: 'Discord username' })).toHaveValue('')
    expect(screen.getByTestId('discord-status')).toHaveTextContent('Add your Discord name')
  })
})

describe('Settings › About', () => {
  it('shows the version and the legal pages, above the Fan Content notice', async () => {
    renderApp('/app/settings')
    const about = (await screen.findByRole('heading', { name: 'About' })).closest('.panel-card') as HTMLElement
    // No build id under test; a build shows its date (version.test.ts).
    expect(within(about).getByTestId('app-version')).toHaveTextContent('Version dev')
    expect(within(about).getByRole('link', { name: 'Privacy Policy' })).toHaveAttribute('href', 'privacy.html')
    expect(within(about).getByRole('link', { name: /Privacy choices/ })).toHaveAttribute('href', 'privacy-choices.html')
    expect(within(about).getByRole('link', { name: 'Terms of Use' })).toHaveAttribute('href', 'terms.html')
    expect(within(about).getByRole('link', { name: 'Support' })).toHaveAttribute('href', 'support.html')
    expect(screen.getByRole('contentinfo')).toHaveTextContent('unofficial Fan Content permitted under the Fan Content Policy')
  })
})
