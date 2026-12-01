import { screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { expect, it } from 'vitest'
import { renderApp } from '../../test/renderApp'

it('the help chat answers about Detailed Logs and counts messages', async () => {
  renderApp('/app/settings')
  await userEvent.type(screen.getByRole('textbox', { name: 'Question for help' }), 'my log has no games')
  await userEvent.click(screen.getByRole('button', { name: 'Ask' }))
  expect(await within(screen.getByRole('list', { name: 'Help chat' })).findByText(/Detailed Logs \(Plugin Support\)/)).toBeInTheDocument()
  expect(screen.getByText(/9 of 10 messages left today/)).toBeInTheDocument()
})
