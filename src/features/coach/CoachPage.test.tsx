import { screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'
import { createFakeServices } from '../../core/services/appServices'
import { renderApp } from '../../test/renderApp'

describe('CoachPage', () => {
  it('shows the deck and links back to its tab', async () => {
    renderApp('/app/coach?deck=ember-rush')
    expect(await screen.findByRole('heading', { level: 1, name: /ember rush/i })).toBeInTheDocument()
    await userEvent.click(screen.getByRole('link', { name: /back to ember rush/i }))
    expect(await screen.findByRole('tab', { name: /ember rush/i })).toHaveAttribute('aria-selected', 'true')
  })

  it('keeps Send disabled for an empty or blank message', async () => {
    renderApp('/app/coach?deck=ember-rush')
    const send = await screen.findByRole('button', { name: /send/i })
    expect(send).toBeDisabled()
    await userEvent.type(screen.getByRole('textbox', { name: /message/i }), '   ')
    expect(send).toBeDisabled()
  })

  it('sends the question, shows the coach typing, then the answer', async () => {
    const services = createFakeServices({ stepMs: 0, delayMs: 60 })
    renderApp('/app/coach?deck=ember-rush', services)
    await userEvent.type(await screen.findByRole('textbox', { name: /message/i }), 'When should I mulligan?')
    await userEvent.click(screen.getByRole('button', { name: /send/i }))
    const log = screen.getByRole('log')
    expect(log).toHaveTextContent('When should I mulligan?')
    expect(await screen.findByText(/coach is typing/i)).toBeInTheDocument()
    expect(await screen.findByText(/mulligan any seven/i, undefined, { timeout: 2000 })).toBeInTheDocument()
    await waitFor(() => expect(screen.queryByText(/coach is typing/i)).not.toBeInTheDocument())
    expect(screen.getByRole('textbox', { name: /message/i })).toHaveValue('')
  })

  it('suggested questions send themselves', async () => {
    renderApp('/app/coach?deck=ember-rush')
    const suggestions = await screen.findAllByRole('button', { name: /\?$/ })
    expect(suggestions).toHaveLength(3)
    await userEvent.click(suggestions[0])
    expect(screen.getByRole('log')).toHaveTextContent(suggestions[0].textContent!)
  })

  it('without a deck, lets you pick one', async () => {
    renderApp('/app/coach')
    await userEvent.click(await screen.findByRole('button', { name: /tidal ward control/i }))
    expect(await screen.findByRole('heading', { level: 1, name: /tidal ward control/i })).toBeInTheDocument()
  })
})
