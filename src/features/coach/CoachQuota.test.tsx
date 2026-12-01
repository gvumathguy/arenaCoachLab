import { screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'
import { renderApp } from '../../test/renderApp'

async function ask(text: string) {
  await userEvent.type(screen.getByRole('textbox', { name: 'Message' }), text)
  await userEvent.click(screen.getByRole('button', { name: 'Send' }))
  await screen.findAllByText((_, el) => el?.classList.contains('msg--coach') ?? false)
}

describe('Coach quota and threads', () => {
  it('a free guest gets 5 questions a week, then is pointed to plans', async () => {
    renderApp('/app/coach?deck=ember-rush')
    for (let i = 0; i < 5; i++) await ask(`question ${i}`)
    expect(await screen.findByRole('alert')).toHaveTextContent(/used this week’s questions \(5\)/)
    expect(screen.getByRole('button', { name: 'Send' })).toBeDisabled()
  })

  it('keeps the conversation when you come back, until New conversation', async () => {
    const first = renderApp('/app/coach?deck=ember-rush')
    await ask('When should I mulligan?')
    first.unmount()
    renderApp('/app/coach?deck=ember-rush', first.services)
    const log = () => screen.getByRole('log', { name: 'Conversation' })
    expect(within(log()).getByText('When should I mulligan?')).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'New conversation' }))
    expect(within(log()).queryByText('When should I mulligan?')).toBeNull()
  })

  it('refuses abuse without counting it', async () => {
    renderApp('/app/coach?deck=ember-rush')
    await ask('kys')
    expect(screen.getByText(/can’t help with that/)).toBeInTheDocument()
    expect(screen.getByText(/5 left this week/)).toBeInTheDocument()
  })
})
