import { screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'
import { renderApp } from './test/renderApp'

describe('routes', () => {
  it('unknown deck id falls back to the dashboard', async () => {
    renderApp('/app/decks/nope')
    expect(await screen.findByRole('heading', { level: 1, name: /dashboard/i })).toBeInTheDocument()
  })
  it('coach route shows the selected deck', async () => {
    renderApp('/app/coach?deck=ember-rush')
    expect(await screen.findByRole('heading', { level: 1, name: /Ember Rush/ })).toBeInTheDocument()
  })
  it('theme toggle switches data-theme on <html>', async () => {
    renderApp('/app')
    const before = document.documentElement.dataset.theme ?? 'dark'
    await userEvent.click(await screen.findByRole('button', { name: /theme/i }))
    expect(document.documentElement.dataset.theme).not.toBe(before)
  })
})
