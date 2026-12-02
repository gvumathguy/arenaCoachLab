import { render, screen } from '@testing-library/react'
import { expect, it } from 'vitest'
import { OpponentName } from './OpponentName'

it('shows the archetype name with the generic deck type under it', () => {
  render(<OpponentName name="The Rock (Golgari Control)" type="Green-Black Midrange" />)
  expect(screen.getByText('The Rock (Golgari Control)')).toHaveClass('opp-name__title')
  expect(screen.getByText('Green-Black Midrange')).toHaveClass('opp-name__type')
})

it('a fallback label is the title alone, with no second line', () => {
  const { container } = render(<OpponentName name="Green-Black Midrange" />)
  expect(container).toHaveTextContent(/^Green-Black Midrange$/)
  expect(container.querySelector('.opp-name__type')).toBeNull()
})
